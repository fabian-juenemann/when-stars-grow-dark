"""Reproduce the DESI DR1 bright galaxy display catalogue. See DESI.md.

Run with Python 3.10 or later. No third-party packages are needed.
Only the packed display positions are written. Use --check for an offline audit.
"""

import argparse
from collections import Counter
from hashlib import sha256
from math import asin, atan2, cos, floor, hypot, log, radians, sin, sqrt
from pathlib import Path
from struct import Struct
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets' / 'cosmos'
OUTPUT = ASSETS / 'desi-bright.bin'
DISPLAY_SHA256 = 'a02c529bd666c1f63c1884f8e808628f57f0eb14fc880611a41994a9026fc579'
BASE = 'https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.2/'
# Published in dr1_survey_catalogs_dr1_LSS_iron_LSScats_v1.2.sha256sum.
CAPS = {
    'NGC': (217600, 27210240, '47dc326d2ffc3beafd09350d372225ba0c8185856f8ef8cadbaf8777d4ce6ab6'),
    'SGC': (82417, 10313280, '7fce46d1a3943046257193d58d78b32851b2dafaec9c0f476dd5dce8e7851437'),
}
HEADER = Struct('<4sIII')
XYZ = Struct('<hhh')
SOURCE = Struct('>qd8xdd85x')  # TARGETID, Z, skip NTILE, RA, DEC, skip weights and ancillary data.
TOTAL = sum(spec[0] for spec in CAPS.values())
NORTH = CAPS['NGC'][0]
DATA_START = 3 * 2880
STEP = 600 / 32767


def fetch(cap):
    """Fetch one fixed, checksummed FITS file in bounded HTTPS ranges."""
    count, size, expected = CAPS[cap]
    name = f'BGS_BRIGHT-21.5_{cap}_clustering.dat.fits'
    data = bytearray()
    while len(data) < size:
        start = len(data)
        stop = min(size, start + 20_000_000)
        portion = f'{start}-{stop - 1}'
        request = Request(BASE + name, headers={'Range': 'bytes=' + portion, 'Accept-Encoding': 'identity'})
        with urlopen(request, timeout=90) as response:
            if response.status != 206 or response.headers.get('Content-Range') != f'bytes {portion}/{size}':
                raise ValueError(f'Unexpected HTTP range for {name}')
            chunk = response.read(stop - start + 1)
            if len(chunk) != stop - start:
                raise ValueError(f'Incorrect response length for {name}')
            data.extend(chunk)
    if sha256(data).hexdigest() != expected:
        raise ValueError(f'Unexpected SHA-256 for {name}')
    # This reader is deliberately limited to the two pinned DESI tables.
    header = {}
    for pos in range(2880, DATA_START, 80):
        card = data[pos:pos + 80].decode('ascii')
        if card[:8].strip() == 'END':
            break
        if card[8] == '=':
            header[card[:8].strip()] = card[10:].split('/')[0].strip().strip("'").strip()
    fields = {'XTENSION': 'BINTABLE', 'DESIDR': 'dr1', 'EXTNAME': 'LSS',
              'NAXIS1': str(SOURCE.size), 'NAXIS2': str(count), 'TFIELDS': '19'}
    for i, key in enumerate(('TARGETID', 'Z', 'NTILE', 'RA', 'DEC'), 1):
        fields[f'TTYPE{i}'] = key
        fields[f'TFORM{i}'] = 'K' if i in (1, 3) else 'D'
    if any(header.get(k) != v for k, v in fields.items()):
        raise ValueError(f'Unexpected FITS table in {name}')
    print(f'{cap} verified {len(data):,} bytes and {count:,} rows', flush=True)
    return memoryview(data)[DATA_START:DATA_START + SOURCE.size * count]


# Gauss-Legendre quadrature on [0, redshift]. Four symmetric pairs suffice
# for this smooth low-redshift integral. Use the same flat model as RGAL.
QUADRATURE = (
    (.1834346424956498, .3626837833783620),
    (.5255324099163290, .3137066458778873),
    (.7966664774136267, .2223810344533745),
    (.9602898564975363, .1012285362903763),
)


def distance(redshift):
    half = .5 * redshift
    value = 0.0
    for x, weight in QUADRATURE:
        lo = 1 + half * (1 - x)
        hi = 1 + half * (1 + x)
        value += weight * (1 / sqrt(.315 * lo**3 + .685) + 1 / sqrt(.315 * hi**3 + .685))
    return half * value * (299792.458 / 67.4) * 3.26156378


def position(ra, dec, redshift):
    """ICRS degrees to the observer-centred Galactic axes in src/config.js."""
    ra, dec = radians(ra), radians(dec)
    x, y, z = cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec)
    gx = -.0548755604 * x - .8734370902 * y - .4838350155 * z
    gy = .4941094279 * x - .4448296300 * y + .7469822445 * z
    gz = -.8676661490 * x - .1980763734 * y + .4559837762 * z
    lon, lat = atan2(gy, gx), asin(max(-1, min(1, gz)))
    direction = (-cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon))
    radius = 60 + 500 * log(distance(redshift) / 54) / log(46500 / 54)
    return XYZ.pack(*(floor(v * radius / STEP + .5) for v in direction))


def read_cap(cap, targets):
    rows = []
    low, high = 1, 0
    for target, redshift, ra, dec in SOURCE.iter_unpack(fetch(cap)):
        if not (0 <= ra < 360 and -90 <= dec <= 90 and .1 < redshift < .4):
            raise ValueError(f'Invalid direction or redshift at {cap} row {len(rows)}')
        if target <= 0 or target in targets:
            raise ValueError(f'Invalid or repeated TARGETID at {cap} row {len(rows)}')
        targets.add(target)
        low, high = min(redshift, low), max(redshift, high)
        # A stable permutation independent of sky direction, distance and file order.
        key = sha256(target.to_bytes(8, 'big')).digest()
        rows.append((key, position(ra, dec, redshift)))
    if len(rows) != CAPS[cap][0]:
        raise ValueError(f'Incorrect {cap} row count')
    print(f'{cap} redshift range {low:.9f} to {high:.9f}', flush=True)
    rows.sort()
    return (point for _, point in rows)


def pack():
    targets = set()
    north = read_cap('NGC', targets)
    south = read_cap('SGC', targets)
    data = bytearray(HEADER.pack(b'DSBG', 1, TOTAL, NORTH))
    # The number from each cap is within half a row of its proportional
    # share in every possible draw range starting at the first point.
    used = 0
    for n in range(1, TOTAL + 1):
        take_north = (n * NORTH + TOTAL // 2) // TOTAL > used
        data.extend(next(north if take_north else south))
        used += take_north
    if used != NORTH or next(north, None) is not None or next(south, None) is not None:
        raise ValueError('Unbalanced Galactic caps')
    return bytes(data)


def audit(data):
    if len(data) != HEADER.size + XYZ.size * TOTAL or HEADER.unpack_from(data) != (b'DSBG', 1, TOTAL, NORTH):
        raise ValueError('Invalid DSBG file')
    if sha256(data).hexdigest() != DISPLAY_SHA256:
        raise ValueError('Packed display positions differ from the documented release')
    north = 0
    points = Counter()
    for i, pos in enumerate(range(HEADER.size, len(data), XYZ.size), 1):
        key = data[pos:pos + XYZ.size]
        points[key] += 1
        y = XYZ.unpack(key)[1]
        north += y > 0
        if y == 0 or 2 * abs(north * TOTAL - i * NORTH) > TOTAL:
            raise ValueError(f'Incorrect Galactic cap balance after {i} positions')
    radii = [hypot(*XYZ.unpack(p)) * STEP for p in points]
    print(f'DSBG {TOTAL:,} rows, {len(points):,} distinct packed positions, '
          f'{TOTAL - len(points):,} repeated positions, radius {min(radii):.6f} to {max(radii):.6f}')
    existing = (ASSETS / 'real-galaxies.bin').read_bytes()
    magic, version, count, _ = HEADER.unpack_from(existing)
    if (magic, version) != (b'RGAL', 2) or len(existing) != HEADER.size + count * 8:
        raise ValueError('Invalid RGAL file')
    overlap = Counter()
    original = set()
    for i in range(HEADER.size, len(existing), 8):
        key = existing[i:i + 6]
        original.add(key)
        if key in points:
            overlap[existing[i + 6] & 7] += 1
    common = original.intersection(points)
    print(f'RGAL {count:,} rows, {len(original):,} distinct packed positions, '
          f'{len(common):,} positions shared with DSBG, {len(original | points.keys()):,} across both')
    print('Matching RGAL rows by survey', dict(sorted(overlap.items())))
    print('DSBG SHA-256', DISPLAY_SHA256)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='audit existing binaries offline')
    args = parser.parse_args()
    data = OUTPUT.read_bytes() if args.check else pack()
    audit(data)
    if not args.check:
        OUTPUT.write_bytes(data)
        print(f'Wrote {OUTPUT.name} ({len(data):,} bytes)')


if __name__ == '__main__':
    main()
