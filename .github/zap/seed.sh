#!/bin/bash
# 讓空白的開發伺服器離開維護模式（學期、行事曆、課表各一筆），並建一個學生帳號，ZAP 才有頁面和 API 可掃。
set -euo pipefail
api=${1:-http://127.0.0.1:8788}/api
json='content-type: application/json'
jar=$(mktemp)
root_pw=${ROOT_PASSWORD:-$(cat "$(dirname "$0")/../../dev/.data/root-password")}   # 開發伺服器第一次啟動時隨機產生
scan_pw=$(openssl rand -hex 12)
curl -sf -c "$jar" -H "$json" -d "{\"id\":\"root\",\"password\":\"$root_pw\"}" "$api/login" >/dev/null
curl -sf -b "$jar" -X PUT -H "$json" -d '{"term":"115-1","termStart":"2026-09-14","termEnd":"2027-01-15","calendar":[["2026-09-14","開學",""]],"source":"cal.ics"}' "$api/school" >/dev/null
row='["111400049012A0","","護二A","掃描用課程","","11","2","必修",2,40,"18","2","王老師",[[1,[1,2],"F101"]],"",""]'
curl -sf -b "$jar" -H "$json" -d "{\"title\":\"掃描\",\"data\":{\"add\":[$row]}}" "$api/courses/versions" >/dev/null
curl -sf -b "$jar" -H "$json" -d "{\"id\":\"s1\",\"name\":\"掃描生\",\"role\":\"student\",\"password\":\"$scan_pw\"}" "$api/admin/accounts" >/dev/null
if curl -sf "$api/bootstrap" | grep -q '"maintenance":{"on":true'; then echo "還在維護模式" >&2; exit 1; fi
rm -f "$jar"
