from datetime import timedelta
from time import time
import logging

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.sessions.models import Session
from django.db.models import Q
from django.core.paginator import Paginator
from django.db import transaction
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.views.decorators.http import require_http_methods

from .forms import RequestForm
from .models import Application, Bucket, Decision, Notice


def allowed(key, value, limit):
    now = timezone.now()
    digest = salted_hmac("access-quota:" + key, value, algorithm="sha256").hexdigest()
    with transaction.atomic():
        bucket, _ = Bucket.objects.get_or_create(digest=digest, defaults={"expires": now + timedelta(hours=1)})
        if bucket.expires <= now:
            bucket.count = 0
            bucket.expires = now + timedelta(hours=1)
        if bucket.count >= limit:
            return False
        bucket.count += 1
        bucket.save()
        return True


def record_application(data):
    user = User(username=data["username"], email=data["email"], is_active=False)
    user.set_password(data["password"])
    with transaction.atomic():
        holders = list(User.objects.filter(Q(username__iexact=user.username) | Q(email__iexact=user.email)))
        if holders:
            for holder in holders:
                if holder.email and allowed("holder", str(holder.pk), 3):
                    Notice.objects.create(user=holder, kind="duplicate")
            return
        if Application.objects.filter(state="pending").count() >= settings.ACCESS_PENDING_LIMIT:
            return
        user.save(force_insert=True)
        Application.objects.create(user=user, reason=data["reason"])
        Notice.objects.create(user=user, kind="received")
        if settings.ACCESS_NOTIFY_ADMIN and allowed("admin", "global", settings.ACCESS_ADMIN_HOURLY_LIMIT):
            Notice.objects.create(user=user, kind="pending")


@require_http_methods(["GET", "POST"])
def apply(request):
    if not settings.ACCESS_OPEN:
        raise Http404
    form = RequestForm(request.POST if request.method == "POST" else None)
    if request.method == "POST":
        # nginx reconstructs this header from the actual peer (also on Unix sockets).
        peer = request.META.get("HTTP_X_REAL_IP")
        if not peer:
            logging.getLogger(__name__).warning("Demande refusée : adresse du frontal absente")
            return HttpResponse(status=403)
        if not allowed("ip", peer, 12):
            return render(request, "request.html", {"limited": True}, status=429)
        if not request.POST.get("website") and form.is_valid():
            data = form.cleaned_data
            if allowed("email", data["email"], 3):
                record_application(data)
        elif not request.POST.get("website"):
            return render(request, "request.html", {"form": form})
        return redirect("/acces/demande?recu=1")
    return render(request, "request.html", {"form": form, "received": request.GET.get("recu") == "1"})


ACTION_LABELS = {"approve": "Approuver", "refuse": "Refuser", "revoke": "Révoquer", "delete": "Supprimer"}
TRANSITIONS = {"approve": ("pending", "approved"), "refuse": ("pending", "refused"),
               "revoke": ("approved", "revoked")}


def listing(request):
    accounts = User.objects.filter(is_staff=False).select_related("application").prefetch_related(
        "access_notices", "access_history"
    ).order_by("-application__created", "-date_joined")
    state = request.GET.get("etat", "pending")
    if state == "pending":
        accounts = accounts.filter(application__state="pending")
    return render(request, "administration.html", {
        "accounts": Paginator(accounts, 25).get_page(request.GET.get("page")),
        "state": state, "message": request.session.pop("access_message", ""),
    })


@require_http_methods(["GET", "POST"])
def administer(request):
    if not settings.ACCESS_OPEN:
        raise Http404
    if not request.user.is_authenticated and request.method == "GET":
        return redirect("/acces/connexion?next=/admin/acces")
    if not request.user.is_staff:
        return render(request, "access_status.html", status=403)
    if request.method == "GET":
        return listing(request)
    if time() - request.session.get("authenticated_at", 0) >= 600:
        return render(request, "recent.html", status=403)
    action = request.POST.get("action", "")
    reason = request.POST.get("reason", "").strip()
    if action not in {*ACTION_LABELS, "resend"} or len(reason) > 400:
        return HttpResponse(status=400)
    with transaction.atomic():
        # Re-read privilege and state under the same SQLite write lock as the decision.
        if not User.objects.filter(pk=request.user.pk, is_staff=True, is_active=True).exists():
            return HttpResponse(status=403)
        target = request.POST.get("account", "")
        if not target.isascii() or not target.isdigit() or len(target) > 18:
            return HttpResponse(status=400)
        user = get_object_or_404(User, pk=target, is_staff=False)
        app = getattr(user, "application", None)
        if action == "resend":
            notices = Notice.objects.filter(user=user, status="failed")
            notices.update(status="queued")
        else:
            if action != "delete" and (not app or app.state != TRANSITIONS[action][0]):
                return render(request, "access_status.html", {"conflict": True}, status=409)
            if request.POST.get("confirm") != "yes":
                return render(request, "confirm.html", {"target": user, "action": action,
                                                       "label": ACTION_LABELS[action]})
            if action == "delete":
                user.delete()
            else:
                app.state = TRANSITIONS[action][1]
                app.save(update_fields=["state", "changed"])
                user.is_active = action == "approve"
                if action == "revoke":
                    # Rotate the session auth hash even if the account is later re-enabled.
                    user.set_unusable_password()
                    for session in Session.objects.all().iterator():
                        if session.get_decoded().get("_auth_user_id") == str(user.pk):
                            session.delete()
                user.save(update_fields=["is_active", "password"])
                Decision.objects.create(user=user, actor=request.user.username, action=ACTION_LABELS[action],
                                        reason=reason if action == "refuse" else "")
                if action in ("approve", "refuse"):
                    Notice.objects.create(user=user, kind=app.state)
                if action == "revoke":
                    user.access_notices.filter(kind="approved").exclude(status="sent").delete()
    request.session["access_message"] = "Envoi reprogrammé." if action == "resend" else "Décision enregistrée."
    return redirect("/admin/acces?etat=tous")
