"""Compatibility entry point for sample_register.register."""
if __name__ == "__main__":
    from runpy import run_module

    run_module("sample_register.register", run_name="__main__")
else:
    from sample_register.register import FLOW, connect, required, key, add, move, history, main

    __all__ = ["FLOW","connect","required","key","add","move","history","main"]
