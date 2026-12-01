#!/bin/bash
# Chặn push thẳng lên dev/main — ép đi qua feature branch + PR.
cmd=$(jq -r '.tool_input.command // empty')

printf '%s' "$cmd" | grep -q 'git push' || exit 0

# Push có nhắc tới dev/main làm target (vd: git push origin dev, git push origin HEAD:main)
if printf '%s' "$cmd" | grep -qE 'git push.*[ :](dev|main)([^[:alnum:]_/-]|$)'; then
  echo "BLOCKED: không push thẳng lên dev/main — tạo feature branch và mở PR." >&2
  exit 2
fi

# Push trống (git push / git push origin) trong khi đang đứng ở dev/main
branch=$(git branch --show-current 2>/dev/null)
if [ "$branch" = "dev" ] || [ "$branch" = "main" ]; then
  if ! printf '%s' "$cmd" | grep -qE 'git push +[^-][^ ]* +[^ ]+'; then
    echo "BLOCKED: đang ở nhánh $branch — không push thẳng, tạo feature branch và mở PR." >&2
    exit 2
  fi
fi

exit 0
