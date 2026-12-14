from .views import reply

PATHS = {"/acces/collection", "/acces/collection/modifier"}


def api_response(get_response):
    def middleware(request):
        if request.path not in PATHS:
            return get_response(request)
        length = request.META.get("CONTENT_LENGTH") or "0"
        if not length.isascii() or not length.isdecimal():
            return reply(400)
        length = length.lstrip("0") or "0"
        if len(length) > 5 or int(length) > 16384:
            return reply(413)
        response = get_response(request)
        response["Cache-Control"] = "private, no-store"
        return response
    return middleware
