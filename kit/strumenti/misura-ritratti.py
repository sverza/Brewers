"""Misura i ritratti dei giocatori: volto, occhi, testa, sagoma. Scrive solo la sezione "misure" di roster/images/inquadrature.json.

  python kit/strumenti/misura-ritratti.py             misura le foto nuove o cambiate
  python kit/strumenti/misura-ritratti.py --tutte     le rimisura tutte
  python kit/strumenti/misura-ritratti.py --verifica  non scrive nulla: esce con 1 se una foto non ha misure aggiornate

Di solito non si lancia da solo: lo fa kit/strumenti/ritratti.mjs, che poi rigenera le versioni leggere.

Il riconoscimento è di MediaPipe (Google, licenza Apache 2.0, gratuito) e avviene tutto su questo computer: nessuna foto viene
inviata altrove. La prima volta il programma prepara un proprio ambiente nella cartella personale (.brewers-ritratti, fuori dal
sito): scarica MediaPipe da PyPI e i suoi tre modelli ufficiali, controllandone l'impronta. Poi funziona anche senza rete.
Le foto originali vengono solo lette. Il sito e GitHub non hanno bisogno di questo programma: usano i numeri che ha scritto.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATI = ROOT / "roster/images/inquadrature.json"
CASA = Path(os.environ.get("BREWERS_RITRATTI") or Path.home() / ".brewers-ritratti")
PACCHETTI = ["mediapipe==1.5.0", "opencv-contrib-python==5.1.0.95"]
FONTE = "https://storage.googleapis.com/mediapipe-models/"
MODELLI = {
    "face_landmarker.task": ("face_landmarker/face_landmarker/float16/1/face_landmarker.task",
                             "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"),
    "pose_landmarker_full.task": ("pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
                                  "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1"),
    "selfie_multiclass_256x256.tflite": ("image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite",
                                         "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0"),
}
LEGGIMI = ("Inquadratura comune dei ritratti. 'composizione' (regola per tutti) e 'correzioni' (ritocchi foto per foto) si cambiano a "
           "mano; 'misure' lo scrive kit/strumenti/misura-ritratti.py. Spiegazione in kit/strumenti/ritratti.mjs e nel README.")
COMPOSIZIONE = {"larghezza": 3.6, "altezza": 5.4, "occhi": 0.27, "asse": 0.6}
# La grandezza del volto è la media di tre misure indipendenti, riportate all'altezza fronte-mento: così un'espressione, un mento
# alzato o una testa girata di lato pesano poco. I due rapporti sono le mediane dei 25 ritratti del Media Day 2025/26.
DA_OCCHI, DA_MODELLO = 2.781, 14.79


def impronta(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()


def ritratti():
    """Le stesse foto di ritratti() in ritratti.mjs."""
    cartella = ROOT / "roster/images"
    tutte = {"roster/images/" + f.name for f in cartella.iterdir() if re.fullmatch(r"new_.*\.jpe?g", f.name, re.I)}
    for f in ("roster/multiseason/identities.json", "roster/brewers_roster.json"):
        if (ROOT / f).exists():
            tutte |= {m[1] for m in re.finditer(r'"[./]*(roster/images/[^"\\]+\.(?:jpe?g|png))"', (ROOT / f).read_text("utf-8"), re.I)}
    return sorted(s for s in tutte if (ROOT / s).is_file())


def leggi():
    d = json.loads(DATI.read_text("utf-8-sig")) if DATI.exists() else {}
    return {"leggimi": LEGGIMI, "composizione": COMPOSIZIONE, "correzioni": {}, "misure": {}, **d}


def scrivi(d):
    """Una foto per riga: le differenze si leggono bene. composizione e correzioni restano quelle che erano."""
    riga = lambda v: json.dumps(v, ensure_ascii=False)
    blocco = lambda v: "{" + ",".join(f"\n  {riga(k)}: {riga(x)}" for k, x in v.items()) + ("\n }" if v else "}")
    testo = "{\n" + ",\n".join(f" {riga(k)}: {blocco(v) if k in ('correzioni', 'misure') else riga(v)}" for k, v in d.items()) + "\n}\n"
    if DATI.exists() and DATI.read_text("utf-8").replace("\r\n", "\n") == testo:
        return False
    bozza = DATI.with_suffix(".tmp")
    bozza.write_text(testo, "utf-8", newline="\n")
    bozza.replace(DATI)
    return True


def modelli():
    cartella = CASA / "modelli"
    cartella.mkdir(parents=True, exist_ok=True)
    for nome, (percorso, atteso) in MODELLI.items():
        f = cartella / nome
        if f.exists() and impronta(f) == atteso:
            continue
        print(f"Scarico il modello {nome}...", flush=True)
        bozza = f.with_suffix(".parziale")
        with urllib.request.urlopen(FONTE + percorso, timeout=60) as r:
            bozza.write_bytes(r.read())
        if impronta(bozza) != atteso:
            bozza.unlink()
            raise SystemExit(f"Il modello {nome} non è quello atteso: non lo uso.")
        bozza.replace(f)
    return cartella


def nell_ambiente():
    """Rilancia questo stesso programma nel suo ambiente, creandolo se manca."""
    if os.environ.get("BREWERS_RITRATTI_DENTRO"):
        raise SystemExit("MediaPipe non si avvia nel suo ambiente: eliminare la cartella " + str(CASA) + " e riprovare.")
    python = CASA / "ambiente" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    prova = lambda: python.exists() and subprocess.run([python, "-c", "import mediapipe, cv2"], capture_output=True).returncode == 0
    if not prova():
        print("Prima volta: preparo MediaPipe in " + str(CASA) + " (circa 130 MB da scaricare).", flush=True)
        subprocess.run([sys.executable, "-m", "venv", str(CASA / "ambiente")], check=True)
        subprocess.run([python, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *PACCHETTI], check=True)
    return subprocess.run([python, __file__, *sys.argv[1:]], env={**os.environ, "BREWERS_RITRATTI_DENTRO": "1"}).returncode


@contextmanager
def zitto():
    """MediaPipe scrive molte righe tecniche sul terminale: qui non servono. Gli errori veri arrivano come eccezioni."""
    sys.stderr.flush()
    vecchio, nulla = os.dup(2), os.open(os.devnull, os.O_WRONLY)
    os.dup2(nulla, 2)
    try:
        yield
    finally:
        os.dup2(vecchio, 2)
        os.close(vecchio)
        os.close(nulla)


class Misuratore:
    def __init__(self):
        import cv2
        import mediapipe as mp
        import numpy as np
        from mediapipe.tasks.python import BaseOptions, vision
        self.cv2, self.mp, self.np = cv2, mp, np
        cartella = modelli()
        base = lambda nome: BaseOptions(model_asset_buffer=(cartella / nome).read_bytes())
        self.volti = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
            base_options=base("face_landmarker.task"), num_faces=5, output_facial_transformation_matrixes=True))
        self.posa = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(base_options=base("pose_landmarker_full.task")))
        self.sagome = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=base("selfie_multiclass_256x256.tflite"), output_confidence_masks=True))

    def _immagine(self, a):
        return self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=self.np.ascontiguousarray(a))

    def _maschere(self, a):  # sfondo, capelli, pelle del corpo, pelle del volto, vestiti, altro
        return [m.numpy_view().squeeze() for m in self.sagome.segment(self._immagine(a)).confidence_masks]

    def apri(self, f):
        cv2, np = self.cv2, self.np
        b = np.frombuffer(f.read_bytes(), np.uint8)
        dritta, cruda = cv2.imdecode(b, cv2.IMREAD_COLOR), cv2.imdecode(b, cv2.IMREAD_UNCHANGED | cv2.IMREAD_IGNORE_ORIENTATION)
        if dritta is None or cruda is None:
            raise ValueError("il file non si riesce a leggere")
        if cruda.ndim == 3 and cruda.shape[2] == 4:  # trasparenza: si guarda la figura sul nero, come nel sito
            return (cruda[..., 2::-1] * (cruda[..., 3:] / float(np.iinfo(cruda.dtype).max)) / (257 if cruda.dtype == np.uint16 else 1)).astype(np.uint8)
        if dritta.shape != cruda.shape[:2] + (3,) or cruda.ndim == 3 and cruda.dtype == np.uint8 and not np.array_equal(dritta, cruda[..., :3]):
            raise ValueError("è girata solo nelle proprietà del file: aprirla, raddrizzarla e salvarla di nuovo")
        return dritta[..., ::-1]

    def misura(self, f):
        np = self.np
        im = self.apri(f)
        H, W = im.shape[:2]
        # Volto: nella foto intera; se è piccolo, nella metà alta; altrimenti intorno al naso indicato dalla posa.
        prove = [(0, 0, W, H), (0, 0, W, H // 2)]
        posa = self.posa.detect(self._immagine(im)).pose_landmarks
        if posa:
            p = posa[0]
            naso, spalle = (p[0].x * W, p[0].y * H), max(40, abs(p[11].x - p[12].x) * W)
            prove.append((int(max(0, naso[0] - spalle)), int(max(0, naso[1] - spalle)), int(min(W, naso[0] + spalle)), int(min(H, naso[1] + spalle))))
        for x0, y0, x1, y1 in prove:
            r = self.volti.detect(self._immagine(im[y0:y1, x0:x1]))
            if r.face_landmarks:
                break
        else:
            raise ValueError("non si trova un volto")
        w, h = x1 - x0, y1 - y0
        punti = [np.array([(p.x * w + x0, p.y * h + y0, p.z * w) for p in v]) for v in r.face_landmarks]
        i = max(range(len(punti)), key=lambda k: np.linalg.norm(punti[k][10] - punti[k][152]))
        L, M = punti[i], r.facial_transformation_matrixes[i]
        sinistro, destro = L[[33, 133]].mean(0), L[[362, 263]].mean(0)
        occhi = (sinistro + destro) / 2
        fronte_mento = np.linalg.norm(L[10] - L[152])
        volto = np.mean([fronte_mento, DA_OCCHI * np.linalg.norm(sinistro - destro), DA_MODELLO * h / -M[2, 3]])
        # Cima della testa, capelli compresi: la si cerca in un riquadro stretto, dove la maschera è più precisa.
        lato, cx, cy = int(fronte_mento * 3.2), L[1, 0], (L[10, 1] + L[152, 1]) / 2
        tx, ty = int(max(0, cx - lato / 2)), int(max(0, cy - lato / 2))
        q = im[ty:ty + lato, tx:tx + lato]
        m = self._maschere(q)
        righe = np.where((np.maximum(m[1], m[3]) > .5).sum(1) >= max(3, q.shape[1] * .012))[0]
        testa = ty + int(righe[0]) if len(righe) else int(L[:, 1].min())
        # Sagoma: i bordi sinistro e destro della figura.
        figura = 1 - self._maschere(im)[0] > .5
        colonne = np.where(figura.sum(0) >= max(4, H * .0025))[0]
        sagoma = [int(colonne[0]), int(colonne[-1])] if len(colonne) else [int(L[:, 0].min()), int(L[:, 0].max())]
        # Lati in cui il fondale è una tinta quasi unita e la figura non arriva: lì, se serve, lo si può prolungare.
        s = max(4, min(W, H) // 90)
        strisce = {"alto": np.s_[:s, :], "sinistra": np.s_[:, :s], "destra": np.s_[:, -s:]}
        unito = lambda a: float(np.max(np.percentile(a.reshape(-1, 3), 99, axis=0) - np.percentile(a.reshape(-1, 3), 1, axis=0))) <= 24
        fondale = [k for k, z in strisce.items() if unito(im[z]) and not figura[z].any()]
        girata = abs(float(np.degrees(np.arctan2(M[0, 2], M[2, 2]))))
        note = [t for t, c in (("Più volti nella foto: si usa il più grande", len(punti) > 1), ("Volto molto girato: controllare la scala", girata > 35),
                               ("Capelli al bordo della foto originale", testa <= 2), ("Fondale non uniforme: il riquadro resta dentro la foto", len(fondale) < 3)) if c]
        cifra = lambda v: round(float(v), 1)
        return {"impronta": impronta(f), "foto": [W, H], "volto": cifra(volto), "occhi": [cifra(occhi[0]), cifra(occhi[1])], "testa": testa,
                "mento": round(float(L[152, 1])), "spalle": [round(posa[0][12].x * W), round(posa[0][11].x * W)] if posa else None,
                "sagoma": sagoma, "fondale": fondale, **({"note": note} if note else {})}


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    d, foto = leggi(), ritratti()
    intere = {s for s, k in d["correzioni"].items() if isinstance(k, dict) and k.get("originale") is True}
    fare = [s for s in foto if s not in intere and ("--tutte" in sys.argv or d["misure"].get(s, {}).get("impronta") != impronta(ROOT / s))]
    if "--verifica" in sys.argv:
        print("\n".join("da misurare: " + s for s in fare) or f"{len(foto)} ritratti: misure aggiornate.")
        return 1 if fare else 0
    guai = []
    if fare:
        try:
            import cv2, mediapipe  # noqa: F401,E401
        except ImportError:
            return nell_ambiente()
        print(f"Misuro {len(fare)} ritratti...", flush=True)
        with zitto():
            m = Misuratore()
        for s in fare:
            if s in d["correzioni"] and s in d["misure"] and "--tutte" not in sys.argv:
                print(f"{s}: la foto è cambiata, controllare che la correzione a mano vada ancora bene")
            try:
                with zitto():
                    d["misure"][s] = m.misura(ROOT / s)
                print(f"{s}: misurata" + "".join("; " + n for n in d["misure"][s].get("note", [])))
            except ValueError as e:
                d["misure"].pop(s, None)
                guai.append(f"{s}: {e}. Resta la foto intera.")
    d["misure"] = {s: d["misure"][s] for s in sorted(d["misure"]) if s in foto}
    print("\n".join(guai + [f"{len(foto)} ritratti, {len(fare) - len(guai)} misurati adesso" + ("" if scrivi(d) else ", nessun cambiamento") + "."]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
