import os

import jwt
from fastapi import Header, HTTPException

JWT_SECRET = os.environ["JWT_SECRET"]


def verify_token_value(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Jeton invalide ou expiré")


def require_token(authorization: str = Header(default="")) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Jeton manquant")
    return verify_token_value(authorization.removeprefix("Bearer "))
