"""Perceptually uniform, colour-vision-safe scales (Crameri 2018, MIT) as 256-step hex strings."""
import numpy as np
from cmcrameri import cm
from common import write_json
def lut(c, lo=0, hi=1): return "".join("%02x%02x%02x" % tuple(int(round(v*255)) for v in c(x)[:3]) for x in np.linspace(lo, hi, 256))
write_json("colormaps.json", {n: lut(getattr(cm, n)) for n in ["batlow", "batlow_r", "lipari", "vik", "grayC", "lapaz", "hawaii"]})
