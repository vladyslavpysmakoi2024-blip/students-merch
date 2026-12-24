from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

import app.features.promo.crud as crud_promo
from app.api.dependencies import get_db
from app.core.rate_limit import rate_limit
from app.features.promo.schemas import PromoApply, PromoResponse

router = APIRouter(prefix="/promo", tags=["Promo"])


# Без логіну, бо промокод можуть вводити й гості; ліміт по IP з запасом на спільну адресу кампусу
@router.post("/apply", response_model=PromoResponse, dependencies=[Depends(rate_limit("promo", 30, 60))])
async def apply_promo(data: PromoApply, db: AsyncSession = Depends(get_db)):
    code = data.promo.strip()
    if not code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Промокод не вказано")

    promo = await crud_promo.get_active_promo(db, promo=code)
    if not promo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Промокод не знайдено або він більше не діє")

    return promo
