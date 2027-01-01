"""safe_pkl.py — load AIST++ .pkl files without executing arbitrary pickle code.
Only numpy array reconstruction + builtins containers are allowed; anything else raises."""
import pickle, io
import numpy as np

_ALLOWED = {
    ("numpy.core.multiarray", "_reconstruct"), ("numpy._core.multiarray", "_reconstruct"),
    ("numpy", "ndarray"), ("numpy", "dtype"),
    ("numpy.core.multiarray", "scalar"), ("numpy._core.multiarray", "scalar"),
    ("builtins", "dict"), ("builtins", "list"), ("builtins", "tuple"),
    ("collections", "OrderedDict"),
}

class _Safe(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) in _ALLOWED:
            return super().find_class(module, name)
        raise pickle.UnpicklingError(f"blocked pickle global {module}.{name}")

def load(path):
    with open(path, "rb") as f:
        return _Safe(io.BytesIO(f.read()), encoding="latin1").load()
