from datetime import timedelta
from time import time
import logging
from ipaddress import ip_address, ip_network
from hashlib import sha256

from django.conf import settings
from django.core import signing
from django.core.exceptions import ValidationError
from django.contrib.auth.models import User
from django.contrib.sessions.models import Session
from django.db.models import Q
from django.core.paginator import Paginator
from django.db import transaction
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from .forms import RequestForm, clean_text, delivery_address
from .models import Application, Decision, Notice, allowed, expired_unverified


def record_application(data):
    user = User(username=data["username"], email=data["email"], is_active=False)
    user.set_password(data["password"])
    with transaction.atomic():
        expired_unverified().delete()
        local, domain = user.email.rsplit("@", 1)
        try:
            # Earlier requests stored Unicode. Decode A-labels even when Python's
            # IDNA2003 codec would fold a character such as ß to a different domain.
            labels = [label[4:].encode("ascii").decode("punycode") if label.startswith("xn--") else label
                      for label in domain.split(".")]
            unicode_email = local + "@" + ".".join(labels)
        except UnicodeError:
            unicode_email = user.email
        holders = User.objects.filter(Q(username__iexact=user.username) | Q(email__iexact=user.email)
                                      | Q(email__iexact=unicode_email))
        if holders:
            for holder in holders:
                if holder.email and allowed("holder", str(holder.pk), 3):
                    same_name = holder.username.lower() == user.username.lower()
                    same_email = holder.email.lower() in (user.email, unicode_email)
                    if same_name and same_email:
                        kind = "dup_both"
                    else:
                        kind = "dup_name" if same_name else "dup_email"
                    Notice.objects.create(user=holder, kind=kind)
            return
        if any(Application.objects.filter(state=state).count() >= settings.ACCESS_PENDING_LIMIT
               for state in ("pending", "unverified")):
            return
        user.save(force_insert=True)
        Application.objects.create(user=user, reason=data["reason"])
        Notice.objects.create(user=user, kind="verify")


@require_http_methods(["GET", "POST"])
def verify(request):
    if not settings.ACCESS_OPEN:
        raise Http404
    token = request.GET.get("token", "")
    try:
        user_id, nonce = signing.loads(token, salt="access-verify", max_age=86400)
    except signing.BadSignature:
        user_id, nonce = None, ""
    candidates = Application.objects.filter(user_id=user_id, state="unverified",
                                            token_digest=sha256(nonce.encode()).hexdigest())

    def current():
        return candidates.filter(created__gt=timezone.now() - timedelta(days=1))

    app = current().select_related("user").first()
    if not app:
        return render(request, "request.html", {"invalid_link": True}, status=410)
    if request.method == "GET":
        return render(request, "request.html", {"verify": True})
    if not app.user.check_password(request.POST.get("password", "")):
        return render(request, "request.html", {"verify": True, "wrong_password": True})
    with transaction.atomic():
        # Check again under the write lock after the expensive password verification.
        if not current().exists():
            return render(request, "request.html", {"invalid_link": True}, status=410)
        pending = Application.objects.filter(state="pending").count()
        if pending >= settings.ACCESS_PENDING_LIMIT:
            return render(request, "request.html", {"full": True}, status=503)
        app.state = "pending"
        app.token_digest = None
        app.save(update_fields=["state", "changed", "token_digest"])
        if pending + 1 == settings.ACCESS_PENDING_LIMIT and allowed("capacity", "global", 1):
            Notice.objects.create(user_id=user_id, kind="capacity")
        elif settings.ACCESS_NOTIFY_ADMIN and allowed("admin", "global", settings.ACCESS_ADMIN_HOURLY_LIMIT):
            Notice.objects.create(user_id=user_id, kind="pending")
    return render(request, "request.html", {"verified": True})


@require_http_methods(["GET", "POST"])
def apply(request):
    if not settings.ACCESS_OPEN:
        raise Http404
    form = RequestForm(request.POST if request.method == "POST" else None)
    if request.method == "POST":
        # nginx reconstructs this header from the actual peer (also on Unix sockets).
        peer = request.META.get("HTTP_X_REAL_IP")
        try:
            address = ip_address(peer)
            peer = str(ip_network((address, 64), strict=False)) if address.version == 6 else str(address)
        except ValueError:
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


def display_identity(user):
    try:
        user.display_email = delivery_address(user.email) if user.email else ""
    except ValidationError:
        user.display_email = user.email.encode("ascii", "backslashreplace").decode()
    user.international = (not user.email.isascii() or any(
        label.startswith("xn--") for label in user.display_email.rpartition("@")[2].lower().split(".")))


def listing(request):
    accounts = User.objects.filter(is_staff=False).select_related("application").prefetch_related(
        "access_notices", "access_history"
    ).order_by("-application__created", "-date_joined")
    state = request.GET.get("etat", "pending")
    if state == "pending":
        accounts = accounts.filter(application__state="pending")
    page = Paginator(accounts, 25).get_page(request.GET.get("page"))
    for user in page:
        display_identity(user)
    return render(request, "administration.html", {
        "accounts": page,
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
    reason = clean_text(request.POST.get("reason", "")).strip()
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
                display_identity(user)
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
