"""Compatibility entry point for sample_register.transfer."""
if __name__ == "__main__":
    from runpy import run_module

    run_module("sample_register.transfer", run_name="__main__")
else:
    from sample_register.transfer import validate, transfer, connect, add, move

    __all__ = ["validate","transfer","connect","add","move"]
