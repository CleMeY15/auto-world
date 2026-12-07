#!/bin/bash
# Keep the reviewed script and the patch together.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
die() { echo "$*" >&2; exit 1; }
script_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
root=
if [[ ${1:-} == --copy ]]; then
    (( EUID != 0 )) || die "Run copy tests as an unprivileged user"
    root=$(realpath -e -- "${2:?copy root required}")
    [[ $root == "$HOME"/.cache/publisher-analyser/* ]] || die "Unexpected copy root"
    shift 2
else
    (( EUID == 0 )) || die "Root required for the installed publisher"
fi
declare -A target=(
    [catalog_functional.py]="$root/usr/local/libexec/aw-private-publish/catalog_functional.py"
    [catalog_browser.cjs]="$root/usr/local/libexec/aw-private-publish/catalog_browser.cjs"
    [probe_filters.py]="$root/usr/local/libexec/aw-private-publish/probe_filters.py"
    [catalog_check.py]="$root/usr/local/libexec/aw-private-publish/catalog_check.py"
    [publisher.py]="$root/usr/local/libexec/aw-private-publish/publisher.py"
    [policy.json]="$root/etc/aw-private-publish/policy.json"
)
declare -A before=(
    [catalog_functional.py]=dc807f6014fc321b65e1f26b6fa045061b5c1f54073bda337f5f31482c8ec7b8
    [catalog_browser.cjs]=fe64617619c1e34b67388c42d25df727d5f5c9701a25e3a1267b60b21d4195d0
    [probe_filters.py]=312dff212396f31036fd15320db11b604068b4f4f58fec3ec60d69e1488fbd84
    [catalog_check.py]=c33833079bae085035d52d0f616266d4a08a4af6a6aa2b6f9219c146d88c0597
    [publisher.py]=290f697f03e59500c38016d88a8feedfe6a8e6f7bc277af49c51f2ab911eb933
    [policy.json]=ca3d9611d802e5a05b1bf7706a661eea5753783bc52a9e18f0d230b28db87458
)
declare -A after=(
    [catalog_functional.py]=aa7e6f9e10474ef19e2141a2feb130f0fb073e49b624bd7aa9147c049948513c
    [catalog_browser.cjs]=de3a36660ee1d3865a610bb44d9d63861f4989fbd3934a7a3d803a1570feadee
    [probe_filters.py]=5f4e793dd70fd1d42818289341e8c6c6573f9f05b24a2f37a4c472c2af5bc6ba
    [catalog_check.py]=96073554089b8704c0277b739c6b6311b6b46567d6d4af441c580fcb43108a37
    [publisher.py]=579c07172e6cbbe52c18e211ffbb2b97606e2ade11cc9358aa44292fd9fbff66
    [policy.json]=cf217367fe41c6af0f11739a122f34a782437228baa694bcecd4f32372c7e387
)
files=(catalog_functional.py catalog_browser.cjs probe_filters.py catalog_check.py publisher.py policy.json)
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
    echo "Original files verified"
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
cp -- "$script_dir/publisher-analyser.patch" "$stage/diff"
matches "$stage/diff" 47c44ca0ae4cf345e519834a1d3cdc457e6920acd336ea9ae6a07a8c0ba2c904 || die "Unexpected patch"
patch --batch --forward --fuzz=0 -p1 -d "$stage" < "$stage/diff"
for f in "${files[@]}"; do
    matches "$stage/$f" "${after[$f]}" || die "Staging mismatch: $f"
done
sync -f "$backup"
# On power loss the pilot can restore either a partial or complete installation.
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
echo "Requalified files verified"
