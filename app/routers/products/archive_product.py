from fastapi import HTTPException

from app.core.dependencies import AdminUser
from app.core.openapi_responses import AUTH, NOT_FOUND
from app.core.request_size import SizeLimitedAPIRouter
from app.database import DbSession
from app.models import Product
from app.schemas.Product import ProductResponse

router = SizeLimitedAPIRouter(prefix="/products", responses={**AUTH, **NOT_FOUND})


@router.patch(
    "/{product_id}/archive",
    response_model=ProductResponse,
)
def archive_product(
    product_id: int,
    db: DbSession,
    _: AdminUser,
):
    product = db.get(Product, product_id)

    if product is None:
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    # 將商品設為下架，但保留資料供訂單與 Admin 查詢。
    product.is_active = False
    db.commit()
    db.refresh(product)

    return product
