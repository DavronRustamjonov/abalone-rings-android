"""Feature preparation shared by training and the saved pipeline."""
import numpy as np


def features(raw, engineered):
    data = np.asarray(raw, dtype=object)
    if not engineered:
        return data
    length, diameter, height, whole, meat, viscera, shell = data[:, 1:].astype(float).T
    ratios = np.column_stack((length * diameter * height, np.log1p(whole),
                              meat / whole, viscera / whole, shell / whole))
    return np.column_stack((data, ratios))
