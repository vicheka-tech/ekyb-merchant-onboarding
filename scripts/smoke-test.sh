#!/usr/bin/env bash
# API smoke test. Usage: e2e.sh <base> <samples-dir>
set -euo pipefail
B=$1; S=$2
# The ops password comes from the same .env.local file as the app
if [ -z "${OPS_PASSWORD:-}" ] && [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
: "${OPS_PASSWORD:?Set OPS_PASSWORD in .env.local first (see .env.example)}"
login() { # phone jar
  curl -s -c $2 -b $2 -X POST $B/api/auth/otp/request -H 'content-type: application/json' -d "{\"phone\":\"$1\"}" >/dev/null
  local n=$(echo "$1" | sed 's/^0/+855/')
  local code=$(curl -s "$B/api/sms?phone=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$n")" | python3 -c "import json,sys;print(json.load(sys.stdin)['messages'][0]['body'][:6])")
  curl -s -c $2 -b $2 -X POST $B/api/auth/otp/verify -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"code\":\"$code\"}"; echo
}
st() { curl -s -c $1 -b $1 -X POST $B/api/me/step -H 'content-type: application/json' -d "$2" | python3 -c "import json,sys;d=json.load(sys.stdin);print('step:',d.get('app',{}).get('step'),'status:',d.get('app',{}).get('status'),d.get('error',''))"; }
up() { curl -s -c $1 -b $1 -X POST $B/api/me/upload -F kind=$2 -F "file=@$S/$3" ${4:-} | python3 -c "import json,sys;d=json.load(sys.stdin);print('upload',sys.argv[1],'->',d.get('app',{}).get('step'),d.get('readError') or d.get('error') or 'ok')" $2; }
selfie() { curl -s -c $1 -b $1 -X POST $B/api/me/upload -F kind=selfie -F "file=@$S/selfie-sample.jpg" -F method=active -F motion=0.06 -F "frame=@$S/selfie-sample.jpg" -F "frame=@$S/selfie-sample.jpg" -F "frame=@$S/selfie-sample.jpg" | python3 -c "import json,sys;d=json.load(sys.stdin);print('selfie ->',d.get('app',{}).get('step'), d.get('error','ok'))"; }
shop() { curl -s -c $1 -b $1 -X POST $B/api/me/upload -F kind=shop -F "file=@$S/shop-sample.jpg" -F lat=${2:-11.57} -F lng=${3:-104.90} -F accuracy=15 | python3 -c "import json,sys;d=json.load(sys.stdin);print('shop ->',d.get('app',{}).get('step'), d.get('error','ok'))"; }
biz() { st $1 "{\"action\":\"save_business\",\"business\":{\"shopName\":\"$2\",\"category\":\"Food & drinks\",\"monthlyVolumeUsd\":${3:-1200},\"province\":\"${4:-Phnom Penh}\",\"address\":\"St 123\"}}"; }

echo "== A: individual clean"; J=/tmp/jA; rm -f $J
login 012000301 $J; st $J '{"action":"set_business_type","businessType":"individual"}'; biz $J "Sophea Noodles"; up $J id id-chan-sophea.png; selfie $J; shop $J; st $J '{"action":"submit"}'

echo "== B: company with co-owner"; J=/tmp/jB; rm -f $J
login 012000302 $J; st $J '{"action":"set_business_type","businessType":"company"}'
up $J moc_certificate moc-angkor-fresh-mart.png; up $J patent_certificate patent-angkor-fresh-mart.png
st $J '{"action":"documents_uploaded"}'; st $J '{"action":"confirm_documents"}'; biz $J "Angkor Fresh Mart" 25000
up $J id id-keo-vannak.png; selfie $J
curl -s -b $J -X POST $B/api/me/coowners -H 'content-type: application/json' -d '{"name":"LIM SREYMOM","phone":"012000399"}' | python3 -c "import json,sys;d=json.load(sys.stdin);print('invite', d.get('error','ok'), d.get('app',{}).get('coOwners'))"
st $J '{"action":"ack_coowners"}'; shop $J; st $J '{"action":"submit"}'
TOKEN=$(curl -s "$B/api/sms?phone=%2B85512000399" | python3 -c "import json,sys;print(json.load(sys.stdin)['messages'][0]['body'].split('/co/')[1])")
echo "co-owner token $TOKEN"; C=/tmp/jCo; rm -f $C
curl -s -c $C -b $C -X POST $B/api/co/$TOKEN/otp; echo
CODE=$(curl -s "$B/api/sms?phone=%2B85512000399" | python3 -c "import json,sys;print(json.load(sys.stdin)['messages'][0]['body'][:6])")
curl -s -c $C -b $C -X POST $B/api/co/$TOKEN/verify -H 'content-type: application/json' -d "{\"code\":\"$CODE\"}"; echo
curl -s -c $C -b $C -X POST $B/api/co/$TOKEN/upload -F kind=id -F "file=@$S/id-lim-sreymom.png"; echo
curl -s -c $C -b $C -X POST $B/api/co/$TOKEN/upload -F kind=selfie -F "file=@$S/selfie-sample.jpg" -F method=active -F motion=0.05 -F "frame=@$S/selfie-sample.jpg" -F "frame=@$S/selfie-sample.jpg" -F "frame=@$S/selfie-sample.jpg"; echo
curl -s -c $C -b $C -X POST $B/api/co/$TOKEN/complete; echo
curl -s -b $J $B/api/me | python3 -c "import json,sys;d=json.load(sys.stdin)['app'];print('B final:',d['status'],d.get('merchantId'),(d.get('khqr') or '')[:40])"

echo "== C: not a director"; J=/tmp/jC; rm -f $J
login 012000303 $J; st $J '{"action":"set_business_type","businessType":"company"}'
up $J moc_certificate moc-mekong-trading.png; up $J patent_certificate patent-mekong-trading.png
st $J '{"action":"confirm_documents"}'; biz $J "Mekong Trading"
up $J id id-keo-vannak.png; selfie $J
curl -s -b $J -X POST $B/api/me/coowners -H 'content-type: application/json' -d '{"name":"CHEA VUTHY","phone":"012000098"}' >/dev/null
curl -s -b $J -X POST $B/api/me/coowners -H 'content-type: application/json' -d '{"name":"MEAS SOKUN","phone":"012000097"}' >/dev/null
st $J '{"action":"ack_coowners"}'; shop $J; st $J '{"action":"submit"}'

echo "== D: wrong doc + unreadable"; J=/tmp/jD; rm -f $J
login 012000304 $J; st $J '{"action":"set_business_type","businessType":"registered_shop"}'
up $J patent_certificate id-chan-sophea.png; up $J patent_certificate shop-sample.jpg
up $J patent_certificate patent-glow-beauty-salon.png; st $J '{"action":"confirm_documents"}'; biz $J "Glow" 1200; up $J id id-chan-sophea.png; selfie $J; shop $J 13.75 100.50; st $J '{"action":"submit"}'

echo "== resume"; J=/tmp/jE; rm -f $J; login 012000302 $J
echo "== ops"; O=/tmp/jO; rm -f $O
curl -s -c $O -X POST $B/api/ops/login -H 'content-type: application/json' -d "{\"username\":\"sokny\",\"password\":\"$OPS_PASSWORD\"}"; echo
curl -s -b $O "$B/api/ops/applications?status=all" | python3 -c "
import json,sys;d=json.load(sys.stdin)
for i in d['items'][:8]: print(i['ref'],i['status'],i['name'],i['fails'],i['warns'],'|',i.get('topIssue'))
print('total',len(d['items']))"
curl -s -b $O "$B/api/ops/stats" | head -c 400; echo
