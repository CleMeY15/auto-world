from django import forms
from django.conf import settings
from django.contrib.auth.forms import AuthenticationForm, UsernameField
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import CommonPasswordValidator, MinimumLengthValidator
from django.core.exceptions import ValidationError


def access_context(request):
    return {"access_open": settings.ACCESS_OPEN, "contact": settings.ACCESS_CONTACT}


class RequestForm(forms.Form):
    username = UsernameField(label="Identifiant", max_length=150, validators=User.username.field.validators)
    email = forms.EmailField(label="Adresse e-mail", max_length=254,
                            widget=forms.EmailInput(attrs={"autocomplete": "email"}))
    password = forms.CharField(label="Mot de passe", max_length=256, strip=False,
                               validators=[MinimumLengthValidator(14).validate, CommonPasswordValidator().validate],
                               widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}),
                               help_text="Au moins 14 caractères. Évitez les mots de passe courants.")
    reason = forms.CharField(label="Motif (facultatif)", max_length=400, required=False,
                             widget=forms.Textarea(attrs={"rows": 2}))
    informed = forms.BooleanField(label="J’ai lu les informations sur le traitement de mes données.")

    def clean_email(self):
        value = self.cleaned_data["email"].lower()
        if len(value) > 254:
            raise ValidationError("Adresse trop longue.")
        return value


class AccessLogin(AuthenticationForm):
    def clean(self):
        # ModelBackend deliberately excludes inactive users. Verify the secret before
        # explaining their state, without admitting them to an authenticated session.
        username = self.cleaned_data.get("username")
        password = self.cleaned_data.get("password")
        if username and password:
            account = User.objects.filter(username=username, is_active=False).first()
            if account:
                if account.check_password(password):
                    app = getattr(account, "application", None)
                    message = {"pending": "Votre demande est en attente d’approbation.",
                               "refused": "Votre accès a été refusé."}.get(app.state if app else "")
                    if message:
                        raise ValidationError(message, code="access_state")
                raise self.get_invalid_login_error()
        return super().clean()
