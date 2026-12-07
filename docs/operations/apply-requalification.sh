#!/bin/bash
# Keep the reviewed script and publisher-requalification.patch together.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
die() { echo "$*" >&2; exit 1; }
script_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
root=
if [[ ${1:-} == --copy ]]; then
    (( EUID != 0 )) || die "Run copy tests as an unprivileged user"
    root=$(realpath -e -- "${2:?copy root required}")
    [[ $root == "$HOME"/.cache/publisher-requal/* ]] || die "Unexpected copy root"
    shift 2
else
    (( EUID == 0 )) || die "Root required for the installed publisher"
fi
declare -A target=(
    [admission.py]="$root/usr/local/libexec/aw-private-publish/admission.py"
    [policy.json]="$root/etc/aw-private-publish/policy.json"
)
declare -A before=(
    [admission.py]=6038c0af3b08f5c47475fd9f98d061b7266a4802399936e4c3ff5c0e29494d03
    [policy.json]=19a0b50d53c84c38dcce454f2c3129d263061ef73dcaf9b0217057d051e97cf3
)
declare -A after=(
    [admission.py]=1d93b2d23720b62f9d4e3b1c747a39b41079e8e2c05138c1cc809f985ce5a7d8
    [policy.json]=8d6f10730b1ce0a8cc736f5fcb554438b81e97f6a155436f43e689f3874037c7
)
files=(admission.py policy.json)
digest() { sha256sum < "$1" | cut -d' ' -f1; }
matches() { [[ $(digest "$1") == "$2" ]]; }
replace_file() {
    local src=$1 dest=$2 temp
    temp=$(mktemp -- "${dest}.XXXXXXXX") || return 1
    # Retain deployed ownership, mode and extended attributes.
    cp --preserve=all -- "$dest" "$temp" &&
        chmod u+w "$temp" &&
        cat -- "$src" > "$temp" &&
        chmod --reference="$dest" "$temp" &&
        sync -f "$temp" &&
        mv -Tf -- "$temp" "$dest" &&
        sync -f "$(dirname "$dest")" && return 0
    rm -f -- "$temp"
    return 1
}
restore() {
    local f
    for f in "${files[@]}"; do
        matches "$backup/$f" "${before[$f]}" || return 1
        matches "${target[$f]}" "${after[$f]}" || matches "${target[$f]}" "${before[$f]}" || return 1
    done
    for f in "${files[@]}"; do
        matches "${target[$f]}" "${before[$f]}" || replace_file "$backup/$f" "${target[$f]}" || return 1
        matches "${target[$f]}" "${before[$f]}" || return 1
    done
}
exec 9< "$root/var/lib/aw-private-publish/private/lock"
flock -xn 9 || die "Publisher busy"
for f in "${files[@]}"; do
    dest=${target[$f]}
    [[ -f $dest && ! -L $dest && $(stat -c '%u:%h' "$dest") == "$EUID:1" ]] || die "Unexpected target $dest"
done
if [[ $# == 2 && $1 == rollback ]]; then
    backup=$(realpath -e -- "$2")
    [[ $(dirname "$backup") == "$root/root" && ${backup##*/} == aw-publisher-backup-* &&
       $(stat -c '%u:%a' "$backup") == "$EUID:700" ]] || die "Unexpected backup directory"
    restore || die "Rollback refused or incomplete: $backup"
    echo "Original pair verified"
    exit 0
fi
[[ $# == 1 && $1 == apply ]] || die "Usage: $0 [--copy ROOT] apply | rollback BACKUP"
for f in "${files[@]}"; do
    matches "${target[$f]}" "${before[$f]}" || die "Unexpected input: $f"
done
backup=$(mktemp -d "$root/root/aw-publisher-backup-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
echo "Backup: $backup"
stage=$backup/stage
mkdir "$stage"
for f in "${files[@]}"; do
    cp -p -- "${target[$f]}" "$backup/$f"
    matches "$backup/$f" "${before[$f]}" || die "Backup mismatch: $f"
    cp -- "$backup/$f" "$stage/$f"
    chmod u+w "$stage/$f"
done
cp -- "$script_dir/publisher-requalification.patch" "$stage/diff"
matches "$stage/diff" 55990319966e4015b1165334f704a84baa56bc1225355f4a7df36175db1ddad6 || die "Unexpected patch"
patch --batch --forward --fuzz=0 -p1 -d "$stage" < "$stage/diff"
for f in "${files[@]}"; do
    matches "$stage/$f" "${after[$f]}" || die "Staging mismatch: $f"
done
sync -f "$backup"
# On power loss the pilot can restore either a partial pair or a complete pair.
recover() {
    local rc=$?
    trap - EXIT INT TERM HUP
    restore || die "Rollback incomplete: $backup"
    echo "Restored originals from $backup" >&2
    exit "$rc"
}
trap recover EXIT
trap 'exit 1' INT TERM HUP
for f in "${files[@]}"; do
    replace_file "$stage/$f" "${target[$f]}"
    matches "${target[$f]}" "${after[$f]}" || die "Installed mismatch: $f"
done
trap - EXIT INT TERM HUP
echo "Requalified pair verified"
