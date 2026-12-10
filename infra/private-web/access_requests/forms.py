import unicodedata

from django import forms
from django.conf import settings
from django.core.validators import RegexValidator
from django.contrib.auth.password_validation import CommonPasswordValidator, MinimumLengthValidator
from django.core.exceptions import ValidationError


def access_context(request):
    return {"access_open": settings.ACCESS_OPEN, "contact": settings.ACCESS_CONTACT,
            "retention_days": settings.ACCESS_RETENTION_DAYS, "controller": settings.ACCESS_CONTROLLER,
            "relay": settings.ACCESS_RELAY, "transfers": settings.ACCESS_TRANSFERS,
            "legal_basis": settings.ACCESS_LEGAL_BASIS}


validate_username = RegexValidator(r"\A[A-Za-z0-9._-]+\Z",
                                   "Utilisez des lettres sans accent, des chiffres, un point, un tiret ou un tiret bas.")


def clean_text(value):
    return "".join(char for char in value if unicodedata.category(char) not in {"Cc", "Cf"})


class PlainTextField(forms.CharField):
    def to_python(self, value):
        return clean_text(super().to_python(value)).strip()


def ascii_email(value):
    if not value:
        return ""
    local, domain = value.rsplit("@", 1)
    return local + "@" + domain.encode("idna").decode("ascii")


def delivery_address(value):
    local, separator, domain = value.rpartition("@")
    if not separator or not local or not local.isascii():
        raise ValidationError("Utilisez des caractères ASCII avant le signe @.")
    try:
        canonical = ascii_email(local + "@" + domain.lower())
        ascii_domain = canonical.rsplit("@", 1)[1]
        if not domain.isascii():
            labels = zip(domain.split("."), ascii_domain.split("."), strict=True)
            if (ascii_domain.encode().decode("idna") != domain.lower() or
                    any(not raw.isascii() and not encoded.startswith("xn--") for raw, encoded in labels)):
                raise UnicodeError
    except UnicodeError:
        raise ValidationError("Utilisez la forme ASCII du domaine internationalisé.")
    if len(canonical) > 254:
        raise ValidationError("Adresse trop longue.")
    return canonical


class RequestForm(forms.Form):
    username = PlainTextField(label="Identifiant", max_length=150, validators=[validate_username])
    email = forms.EmailField(label="Adresse e-mail", max_length=254,
                            widget=forms.EmailInput(attrs={"autocomplete": "email"}))
    password = forms.CharField(label="Mot de passe", max_length=256, strip=False,
                               validators=[MinimumLengthValidator(14).validate, CommonPasswordValidator().validate],
                               widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}),
                               help_text="Au moins 14 caractères. Évitez les mots de passe courants.")
    reason = PlainTextField(label="Motif (facultatif)", max_length=400, required=False,
                             widget=forms.Textarea(attrs={"rows": 2}))
    informed = forms.BooleanField(label="J’ai lu les informations sur le traitement de mes données.")

    def clean_email(self):
        return delivery_address(self.cleaned_data["email"]).lower()
