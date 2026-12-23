"""Generate sample (fake) Cambodian ID cards, passports and business certificates for the demo.
Usage: python3 scripts/make_samples.py <path-to-NotoSansKhmer.ttf>
All images carry a SAMPLE watermark and are not real documents."""
import json, sys, random, zlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "samples"
DATA = json.loads((ROOT / "src" / "lib" / "demo-data.json").read_text())
KHMER = sys.argv[1]
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FS = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FM = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

def font(p, s): return ImageFont.truetype(p, s)
def kh(s): return ImageFont.truetype(KHMER, s, layout_engine=ImageFont.Layout.RAQM)

def watermark(img, text="SAMPLE · NOT A REAL DOCUMENT"):
    w, h = img.size
    layer = Image.new("RGBA", (w * 2, h * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(FB, max(18, w // 22))
    for y in range(0, h * 2, max(60, h // 5)):
        d.text((0 if (y // 60) % 2 else 80, y), (text + "      ") * 4, font=f, fill=(200, 30, 30, 55))
    layer = layer.rotate(18, resample=Image.BICUBIC).crop((w // 2, h // 2, w // 2 + w, h // 2 + h))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")

def face(size, seed, bg):
    r = random.Random(seed)
    img = Image.new("RGB", size, bg)
    d = ImageDraw.Draw(img)
    w, h = size
    skin = r.choice([(224, 182, 145), (205, 160, 120), (190, 145, 105), (215, 170, 130)])
    hair = r.choice([(25, 20, 18), (40, 30, 25), (15, 15, 15)])
    shirt = r.choice([(240, 240, 240), (40, 60, 110), (90, 90, 90), (250, 250, 250)])
    d.ellipse((w * .12, h * .70, w * .88, h * 1.25), fill=shirt)
    d.rectangle((w * .42, h * .58, w * .58, h * .76), fill=skin)
    d.ellipse((w * .25, h * .14, w * .75, h * .66), fill=skin)
    d.chord((w * .22, h * .08, w * .78, h * .52), 180, 360, fill=hair)
    for ex in (.40, .60):
        d.ellipse((w * ex - 6, h * .38 - 4, w * ex + 6, h * .38 + 4), fill=(30, 25, 20))
    d.arc((w * .42, h * .46, w * .58, h * .56), 20, 160, fill=(150, 70, 60), width=3)
    return img

def id_card(p):
    W, H = 1012, 638
    img = Image.new("RGB", (W, H), (236, 243, 250))
    d = ImageDraw.Draw(img)
    for i in range(0, W, 6):  # guilloche-ish background
        d.arc((i - 300, 120, i + 300, 900), 200, 340, fill=(210, 225, 240), width=1)
    d.rectangle((0, 0, W, 92), fill=(22, 62, 128))
    d.text((W // 2, 30), "ព្រះរាជាណាចក្រកម្ពុជា", font=kh(30), fill="white", anchor="mm")
    d.text((W // 2, 70), "KINGDOM OF CAMBODIA · NATIONAL IDENTITY CARD", font=font(FB, 22), fill="white", anchor="mm")
    d.text((W // 2, 118), "អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែរ", font=kh(24), fill=(22, 62, 128), anchor="mm")
    photo = face((260, 330), p["key"], (200, 215, 235))
    img.paste(photo, (50, 160))
    d.rectangle((50, 160, 310, 490), outline=(22, 62, 128), width=3)
    if p.get("tampered"):
        # pasted-over photo: misaligned patch with a different background and a hard seam
        patch = face((228, 290), p["key"] + "x", (236, 226, 214)).filter(ImageFilter.SMOOTH)
        img.paste(patch, (70, 186))
        d.line((70, 186, 298, 186), fill=(250, 250, 250), width=2)
        d.line((298, 186, 298, 476), fill=(120, 120, 120), width=1)
    x = 345
    rows = [("ID No.", p["idNumber"]), ("Name", p["fullName"]), ("Sex", p["sex"]), ("Date of birth", p["dob"]), ("Address", p["address"]), ("Expiry", p["expiry"])]
    d.text((x, 160), p["khmerName"], font=kh(34), fill=(20, 20, 20))
    y = 215
    for k, v in rows:
        d.text((x, y), k, font=font(F, 18), fill=(90, 100, 120))
        d.text((x + 170, y - 3), v, font=font(FB, 24), fill=(15, 15, 15))
        y += 46
    mrz = f"IDKHM{p['idNumber']}<<<<<<<<<<<<<<<"[:30]
    d.rectangle((0, H - 100, W, H), fill=(245, 245, 240))
    d.text((40, H - 88), mrz, font=font(FM, 30), fill=(30, 30, 30))
    d.text((40, H - 48), (p["fullName"].replace(" ", "<<") + "<" * 30)[:30], font=font(FM, 30), fill=(30, 30, 30))
    return watermark(img)

def passport(p):
    W, H = 1012, 700
    img = Image.new("RGB", (W, H), (248, 244, 232))
    d = ImageDraw.Draw(img)
    for i in range(0, H, 8):
        d.line((0, i, W, i + 40), fill=(240, 232, 215))
    d.text((40, 30), "ព្រះរាជាណាចក្រកម្ពុជា  KINGDOM OF CAMBODIA", font=kh(26), fill=(120, 30, 40))
    d.text((40, 80), "PASSPORT · លិខិតឆ្លងដែន", font=kh(26), fill=(120, 30, 40))
    img.paste(face((250, 320), p["key"], (225, 225, 230)), (40, 140))
    x, y = 330, 140
    for k, v in [("Type", "P"), ("Country code", "KHM"), ("Passport No.", p["idNumber"]), ("Surname / Given names", p["fullName"]), ("Nationality", "CAMBODIAN"), ("Date of birth", p["dob"]), ("Sex", p["sex"]), ("Date of expiry", p["expiry"])]:
        d.text((x, y), k, font=font(F, 16), fill=(110, 100, 90)); d.text((x, y + 18), v, font=font(FB, 22), fill=(20, 20, 20)); y += 46
    sur, given = p["fullName"].split(" ", 1)
    d.rectangle((0, H - 120, W, H), fill=(252, 250, 244))
    d.text((30, H - 105), f"P<KHM{sur}<<{given}".ljust(44, "<"), font=font(FM, 30), fill=(20, 20, 20))
    d.text((30, H - 60), f"{p['idNumber']}<0KHM{p['dob'].replace('-', '')[2:]}0{p['sex']}{p['expiry'].replace('-', '')[2:]}".ljust(44, "<"), font=font(FM, 30), fill=(20, 20, 20))
    return watermark(img)

def seal(d, cx, cy, r, color, text):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color, width=5)
    d.ellipse((cx - r + 14, cy - r + 14, cx + r - 14, cy + r - 14), outline=color, width=2)
    d.text((cx, cy), text, font=font(FB, 18), fill=color, anchor="mm")

def certificate(doc):
    W, H = 900, 1240
    img = Image.new("RGB", (W, H), (253, 251, 245))
    d = ImageDraw.Draw(img)
    moc = doc["kind"] == "moc_certificate"
    accent = (30, 70, 140) if moc else (150, 40, 40)
    d.rectangle((20, 20, W - 20, H - 20), outline=accent, width=6)
    d.rectangle((34, 34, W - 34, H - 34), outline=accent, width=2)
    d.text((W // 2, 90), "ព្រះរាជាណាចក្រកម្ពុជា", font=kh(30), fill=(20, 20, 20), anchor="mm")
    d.text((W // 2, 130), "KINGDOM OF CAMBODIA", font=font(FS, 24), fill=(20, 20, 20), anchor="mm")
    d.text((W // 2, 160), "Nation  Religion  King", font=font(F, 18), fill=(60, 60, 60), anchor="mm")
    if moc:
        d.text((80, 220), "ក្រសួងពាណិជ្ជកម្ម", font=kh(24), fill=accent)
        d.text((80, 258), "MINISTRY OF COMMERCE", font=font(FB, 20), fill=accent)
        title, sub = "CERTIFICATE OF INCORPORATION", "Business Registration Department"
    else:
        d.text((80, 220), "អគ្គនាយកដ្ឋានពន្ធដារ", font=kh(24), fill=accent)
        d.text((80, 258), "GENERAL DEPARTMENT OF TAXATION", font=font(FB, 20), fill=accent)
        title, sub = "PATENT TAX CERTIFICATE", f"Tax year {doc['issued'][:4]}"
    d.text((W // 2, 360), title, font=font(FS, 34), fill=(20, 20, 20), anchor="mm")
    d.text((W // 2, 402), sub, font=font(F, 18), fill=(80, 80, 80), anchor="mm")
    reg = next((c for c in DATA["mocRegistry"] if c["name"] == doc["businessName"]), None)
    rows = [("Business name", doc["businessName"])]
    if moc:
        rows += [("Registration number", doc["registrationNumber"]), ("Company type", reg["type"]), ("Registered address", reg["address"]), ("Date of incorporation", doc["issued"])]
    else:
        rows += [("Tax identification number (TIN)", doc["taxId"]), ("Taxpayer / owner", doc["owner"]), ("Date of issue", doc["issued"]), ("Valid until", doc["validUntil"])]
    y = 480
    for k, v in rows:
        d.text((90, y), k, font=font(F, 18), fill=(90, 90, 90))
        # wrap long values
        words, line, lines = v.split(), "", []
        for wd in words:
            if len(line + " " + wd) > 42: lines.append(line); line = wd
            else: line = (line + " " + wd).strip()
        lines.append(line)
        for ln in lines:
            d.text((90, y + 26), ln, font=font(FB, 26), fill=(15, 15, 15)); y += 34
        y += 44
    if doc.get("tampered"):
        # a re-typed value pasted over the original: off-baseline, different font and a white box edge
        d.rectangle((86, 502, 540, 540), fill=(255, 255, 255), outline=(235, 235, 235))
        d.text((93, 507), doc["businessName"], font=font("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", 29), fill=(40, 40, 40))
    seal(d, W - 210, H - 230, 105, (190, 30, 30), "SEAL")
    d.text((90, H - 200), "Authorised signature", font=font(F, 16), fill=(90, 90, 90))
    d.line((90, H - 210, 380, H - 210), fill=(60, 60, 60), width=2)
    d.text((90, H - 260), "~ S. Rathana ~", font=font(FS, 28), fill=(30, 50, 120))
    d.text((90, H - 110), f"Verify: {'moc.gov.kh' if moc else 'tax.gov.kh'} · Ref {zlib.crc32(doc["file"].encode()) % 10**8:08d}", font=font(FM, 16), fill=(80, 80, 80))
    return watermark(img)

random.seed(7)
for p in DATA["people"] + DATA.get("seedPeople", []):
    (passport(p) if p["idType"] == "passport" else id_card(p)).save(OUT / p["file"])
for doc in DATA["documents"]:
    certificate(doc).save(OUT / doc["file"])
# a "shop" photo for seeding
shop = Image.new("RGB", (1200, 900), (180, 200, 220)); d = ImageDraw.Draw(shop)
d.rectangle((0, 600, 1200, 900), fill=(120, 110, 100)); d.rectangle((150, 250, 1050, 650), fill=(230, 220, 200))
d.rectangle((150, 200, 1050, 290), fill=(200, 40, 40)); d.text((600, 245), "MINI MART", font=font(FB, 54), fill="white", anchor="mm")
d.rectangle((420, 380, 780, 650), fill=(70, 90, 110)); shop = watermark(shop, "SAMPLE PHOTO"); shop.save(OUT / "shop-sample.jpg", quality=85)
selfie = face((720, 960), "selfie", (210, 220, 230)); watermark(selfie, "SAMPLE PHOTO").save(OUT / "selfie-sample.jpg", quality=85)
print("ok", len(list(OUT.iterdir())))
