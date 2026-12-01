"""Santhosh's administration routes. Every route inherits the role check."""

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.crud import admin
from app.db import get_db
from app.models import User
from app.schemas.user import UserOut
from app.schemas.admin import AdminServiceOut, ServiceIn, UserStatusIn
from app.schemas.category import CategoryOut
from app.schemas.service import ServiceOut

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get('/categories', response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return admin.list_categories(db)


@router.get('/services', response_model=list[AdminServiceOut])
def list_services(db: Session = Depends(get_db)):
    services, cutoff = admin.list_services(db)
    return [AdminServiceOut(**ServiceOut.model_validate(s).model_dump(), is_stale=admin.is_stale(s, cutoff))
            for s in services]


@router.post('/services', response_model=ServiceOut, status_code=201)
def create_service(data: ServiceIn, db: Session = Depends(get_db)):
    return admin.save_service(db, data)


@router.put('/services/{service_id}', response_model=ServiceOut)
def update_service(service_id: int, data: ServiceIn, db: Session = Depends(get_db)):
    return admin.save_service(db, data, service_id)


@router.delete('/services/{service_id}', status_code=204)
def delete_service(service_id: int, db: Session = Depends(get_db)):
    admin.delete_service(db, service_id)
    return Response(status_code=204)


@router.get('/users', response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    return admin.list_users(db)


@router.patch('/users/{user_id}', response_model=UserOut)
def set_user_active(user_id: int, data: UserStatusIn, db: Session = Depends(get_db),
                    actor: User = Depends(require_admin)):
    return admin.set_user_active(db, user_id, data.is_active, actor.id)
