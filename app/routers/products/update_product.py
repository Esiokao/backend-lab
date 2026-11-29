from fastapi import HTTPException

from app.core.dependencies import AdminUser
from app.core.events import EventType
from app.core.openapi_responses import AUTH, NOT_FOUND
from app.core.params import DbId
from app.core.request_size import SizeLimitedAPIRouter
from app.database import DbSession
from app.models import Category, NotificationOutbox, Product
from app.schemas.Product import ProductPatch, ProductResponse

router = SizeLimitedAPIRouter(prefix="/products", responses={**AUTH, **NOT_FOUND})


@router.patch(
    "/{product_id}",
    response_model=ProductResponse,
)
def update_product(
    product_id: DbId,
    payload: ProductPatch,
    db: DbSession,
    _: AdminUser,
):
    product = db.get(Product, product_id)

    if product is None:
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    old_stock = product.stock
    update_data = payload.model_dump(
        exclude_unset=True,
        exclude_none=True,
    )

    # 允許明確用 null 解除商品分類；其他 nullable 欄位維持既有行為。
    if "category_id" in payload.model_fields_set and payload.category_id is None:
        update_data["category_id"] = None

    if (
        update_data.get("category_id") is not None
        and db.get(Category, update_data["category_id"]) is None
    ):
        raise HTTPException(status_code=404, detail="Category not found")

    for field, value in update_data.items():
        setattr(product, field, value)

    new_stock = product.stock

    # 只在庫存從無貨變成有貨時建立補貨事件。
    # 其他庫存變動不通知，避免每次扣庫存都通知追蹤者。
    if old_stock == 0 and new_stock > 0:
        db.add(
            NotificationOutbox(
                event_type=EventType.product_restocked,
                payload={"product_id": product.id},
            )
        )

    db.commit()
    db.refresh(product)

    return product
