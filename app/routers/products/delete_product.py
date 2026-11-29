from fastapi import HTTPException, status
from sqlalchemy import select

from app.core.dependencies import AdminUser
from app.core.openapi_responses import AUTH, NOT_FOUND
from app.core.params import DbId
from app.core.request_size import SizeLimitedAPIRouter
from app.database import DbSession
from app.models import OrderItem, Product

router = SizeLimitedAPIRouter(prefix="/products", responses={**AUTH, **NOT_FOUND})


@router.delete(
    "/{product_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_product(
    product_id: DbId,
    db: DbSession,
    _: AdminUser,
):
    product = db.get(Product, product_id)

    if product is None:
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    # 商品只要被既有訂單引用，就不能刪除。
    # 這裡先檢查，讓 API 穩定回傳 409，
    # 不依賴資料庫在 commit 時才拋出 IntegrityError。
    referenced_item_id = db.scalar(
        select(OrderItem.id).where(OrderItem.product_id == product_id).limit(1)
    )

    if referenced_item_id is not None:
        raise HTTPException(
            status_code=409,
            detail="Product is referenced by existing order items",
        )

    # 沒有訂單引用時才真正刪除商品。
    # ProductFollow 的 ON DELETE CASCADE 會一併刪除關注資料。
    db.delete(product)
    db.commit()
