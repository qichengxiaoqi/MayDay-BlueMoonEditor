"""Deterministic albedo map for the public edition. No network or media files."""
import cv2
import numpy as np


def albedo(width=1536, height=768):
    rng = np.random.default_rng(1218)
    # Layer large plains, smaller rock formations and fine grain on the sphere.
    field = np.full((height, width), 0.52, np.float32)
    for n, gain in [(14, .046), (23, .042), (42, .025), (90, .019), (192, .014), (380, .012), (768, .01)]:
        coarse = rng.standard_normal((n, n * 2), dtype=np.float32)
        field += cv2.resize(coarse, (width, height), interpolation=cv2.INTER_CUBIC) * gain
    # Bright rims, darker bowls and a soft shadow on the far side of each crater.
    for _ in range(1450):
        r = min(38, 1.2 * rng.pareto(1.5) + 1)
        cx, cy = int(rng.integers(width)), int(rng.integers(height))
        pad = int(r * 1.55) + 2
        x0, y0 = max(0, cx - pad), max(0, cy - pad)
        x1, y1 = min(width, cx + pad + 1), min(height, cy + pad + 1)
        y, x = np.ogrid[y0:y1, x0:x1]
        dx, dy = (x - cx) / r, (y - cy) / r
        radius = np.hypot(dx, dy)
        rim = np.exp(-((radius - .92) / .17) ** 2)
        bowl = np.clip(1 - radius ** 2, 0, 1)
        field[y0:y1, x0:x1] += .045 * rim + bowl * (.095 * (dx + dy) - .057)
    gray = np.clip(field * 255, 0, 255).astype(np.uint8)
    return cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB)
