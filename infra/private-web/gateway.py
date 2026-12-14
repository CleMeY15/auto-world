import os
from pathlib import Path
import re
from time import time
from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.auth import logout
from django.contrib.auth.views import LoginView
from django.utils.crypto import salted_hmac
from django.http import FileResponse, HttpResponse
from django.shortcuts import render
from django.urls import path, re_path
from django.views.decorators.http import require_http_methods

from member_library.views import collection, reply

PAGES = {"/", "/demo", "/carte-grise", "/historique-vehicule", "/importation"}
REPORT = re.compile(r"/demo/rapports/[\w-]+/[\w-]+", re.ASCII)
STATIC = re.compile(r"/_next/static/(?:[\w.@~-]+/)*[\w.@~-]+", re.ASCII)
API = re.compile(r"/api/demo/(?:v2/catalog|(?:v2/|v3/)?search|(?:v2/)?listings/[\w-]+)", re.ASCII)
CATALOG = re.compile(r"/catalogue(?:/(?:favoris|[1-9][0-9]{0,19}))?", re.ASCII)
RECETTE_API = re.compile(r"/recette/api/demo/(?:v2/catalog|v[23]/search|v2/listings/lst_[0-9a-f]{64})")
RECETTE_STATIC = re.compile(
    r"/recette/_next/static/(?:chunks/[\w~-]+\.(?:css|js)|media/[\w-]+\.[\w~-]+\.(?:svg|webp)|"
    r"[\w-]+/_(?:build|ssg|clientMiddleware)Manifest\.js)", re.ASCII
)


def catalog_enabled():
    return os.environ.get("AUTOFIND_PRIVATE_CATALOG") == "1"


def library_enabled():
    return catalog_enabled() and os.environ.get("AUTOFIND_MEMBER_LIBRARY") == "1"


def session_scope(request):
    return salted_hmac("aw.catalogue.favorites.v1", request.session.session_key, algorithm="sha256").hexdigest()


def recette_enabled():
    return catalog_enabled() and os.environ.get("AUTOFIND_PRIVATE_RECETTE") == "1"


def page_target(value):
    # Only canonical document paths. The query and fragment remain opaque.
    if not value or len(value) > 8192 or not value.startswith("/") or value.startswith("//"):
        return False
    if "\\" in value or any(ord(c) < 32 or ord(c) == 127 for c in value):
        return False
    pathname = urlsplit(value).path
    if pathname == "/analyser":
        return catalog_enabled()
    if pathname == "/recette/demo":
        return recette_enabled()
    if pathname == "/demo/mise-plafond":
        return not catalog_enabled()
    detail = CATALOG if catalog_enabled() else REPORT
    return pathname in PAGES or bool(detail.fullmatch(pathname))


class PrivateLogin(LoginView):
    template_name = "access.html"

    def form_valid(self, form):
        response = super().form_valid(form)
        self.request.session["authenticated_at"] = time()
        return response

    def get_redirect_url(self):
        target = super().get_redirect_url()
        if target == "/admin/acces" and getattr(settings, "ACCESS_OPEN", False):
            return target
        if page_target(target):
            if catalog_enabled() and target in {"/", "/demo"}:
                return "/catalogue"
            return target
        return "/catalogue" if catalog_enabled() else "/demo"


def check(request):
    if not request.user.is_authenticated:
        return HttpResponse(status=401)
    target = request.headers.get("X-Original-URI", "")
    pathname = target.partition("?")[0]
    permitted = (page_target(target) or (not catalog_enabled() and API.fullmatch(pathname)) or pathname == "/icon.svg"
                 or (STATIC.fullmatch(pathname) and ".." not in pathname and "/./" not in pathname))
    if recette_enabled() and pathname.startswith("/recette/"):
        permitted = permitted or RECETTE_API.fullmatch(pathname) or RECETTE_STATIC.fullmatch(pathname) or pathname == "/recette/icon.svg"
    lookup = catalog_enabled() and pathname in ("/catalogue/favoris/lecture", "/catalogue/apercu")
    response = HttpResponse(status=204 if permitted or lookup else 403)
    if catalog_enabled() and (CATALOG.fullmatch(pathname) or lookup) and response.status_code == 204:
        response["X-Aw-Favorites-Scope"] = session_scope(request)
        if library_enabled():
            response["X-Aw-Member-Library"] = "1"
    return response


LAUNCH_ASSETS = Path(__file__).resolve().parent / "launch"


@require_http_methods(["GET", "HEAD"])
def launch_asset(request, filename, media_type):
    if filename == "launch.webp" and request.GET.get("variant") == "wordmark":
        filename = "wordmark.webp"
    return FileResponse((LAUNCH_ASSETS / filename).open("rb"), content_type=media_type)


def enter(request):
    target = request.headers.get("X-Original-URI", "")
    if request.method in {"GET", "HEAD"} and target.partition("?")[0] == "/":
        return render(request, "launch.html")
    if request.method != "GET" or not page_target(target):
        return HttpResponse(status=401)
    return render(request, "access.html", {"next": target}, status=401)


@require_http_methods(["GET", "POST"])
def leave(request):
    if request.method == "POST":
        logout(request)
        response = render(request, "access.html", {"signed_out": True})
        response.headers["Clear-Site-Data"] = '"cache", "storage"'
        return response
    return render(request, "access.html", {"leave": True})


def csrf_error(request, reason=""):
    if request.path in {"/acces/collection", "/acces/collection/modifier"}:
        return reply(403)
    return render(request, "access.html", {"expired": True}, status=403)


def clear_storage(request):
    return HttpResponse(
        "try { localStorage.clear(); sessionStorage.clear(); } catch {}"
        "if ('BroadcastChannel' in window) { const c=new BroadcastChannel('aw-private-session');"
        "c.postMessage('logout'); c.close(); }", content_type="application/javascript")


def fragment(request):
    return HttpResponse(
        "const target=document.querySelector('[name=next]');"
        "if(target && location.hash) target.value=target.value.split('#')[0]+location.hash;",
        content_type="application/javascript")


urlpatterns = [
    path("acces/collection", collection),
    path("acces/collection/modifier", collection, {"modify": True}),
    path("session-check", check),
    path("acces/launch.webp", launch_asset, {"filename": "launch.webp", "media_type": "image/webp"}),
    path("acces/launch.js", launch_asset, {"filename": "launch.js", "media_type": "application/javascript"}),
    path("acces/connexion", PrivateLogin.as_view()),
    path("acces/deconnexion", leave),
    path("acces/fragment.js", fragment),
    path("acces/clear.js", clear_storage),
]
if "access_requests" in settings.INSTALLED_APPS:
    from access_requests.views import administer, apply, verify
    urlpatterns += [path("acces/demande", apply), path("acces/confirmer", verify), path("admin/acces", administer)]
urlpatterns.append(re_path(r"^.*$", enter))
