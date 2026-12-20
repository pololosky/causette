import os
import shutil

import psutil
import yaml


def detect_profile_name() -> str:
    forced = os.getenv("PROFILE")  # permet de forcer un profil
    if forced:
        return forced
    ram_gb = psutil.virtual_memory().total / 1e9
    if shutil.which("nvidia-smi"):
        return "puissant"
    if ram_gb >= 8:
        return "standard"
    return "leger"


def load_profile() -> tuple[str, dict]:
    with open(os.path.join(os.path.dirname(__file__), "config.yaml"), encoding="utf-8") as f:
        profiles = yaml.safe_load(f)["profiles"]
    name = detect_profile_name()
    print(f"[hardware] profil choisi : {name}")
    return name, profiles[name]
