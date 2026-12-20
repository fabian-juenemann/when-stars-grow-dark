"""Extract the native temperature pixels of one Planck PR3 SMICA field.

Run with Python 3.10 or later. Only the standard library is needed.
The source FITS files stay at IRSA. See PLANCK-FIELD.md for the geometry.
"""

import argparse
import hashlib
import math
import struct
from pathlib import Path
from urllib.request import Request, urlopen


ROOT = "https://irsa.ipac.caltech.edu/data/Planck/release_3/"
SOURCE = ROOT + "all-sky-maps/maps/component-maps/cmb/COM_CMB_IQU-smica_2048_R3.00_full.fits"
MASK_ROOT = ROOT + "ancillary-data/masks/COM_Mask_CMB-"
COMMON = MASK_ROOT + "common-Mask-Int_2048_R3.00.fits"
INPAINTING = MASK_ROOT + "Inpainting-Mask-Int_2048_R3.00.fits"
OUTPUT = Path(__file__).resolve().parents[1] / "assets/cosmos/planck-smica-240.bin"

NSIDE = 2048
PARENT_NSIDE = 16
PARENT = 240
SIDE = NSIDE // PARENT_NSIDE
COUNT = SIDE * SIDE
FIRST = PARENT * COUNT
SOURCE_SHA256 = "6279a9cf155accf29bc02bdd05fc4f7b4cf6905f1d1ef8596ab62b3245dea830"
MASK_SHA256 = "cb2c9d94f1a18557fc6ab41f7fbfd222fc5e8dc55a331377f88157e7e045f75b"
FIELD_SHA256 = "1225cafc030cc6c86bc42d596bde47855d3e1582aa7e76160f576ca0ca45a844"


def read_range(url, start, size, total):
    """Reject full files, a changed layout and truncated responses before packing."""
    end = start + size - 1
    request = Request(url, headers={
        "Range": f"bytes={start}-{end}",
        "Accept-Encoding": "identity",
    })
    with urlopen(request, timeout=30) as reply:
        expected = f"bytes {start}-{end}/{total}"
        if reply.status != 206 or reply.headers.get("Content-Range") != expected:
            raise ValueError(f"Expected HTTP 206 with Content-Range {expected}")
        data = reply.read(size + 1)
        if len(data) != size:
            raise ValueError(f"Expected {size} bytes and received {len(data)}")
        return data


def check_header(header, stride):
    """Check the primary HDU and the first binary table of these three PR3 files."""
    values = {}
    for offset in range(2880, len(header), 80):
        card = header[offset:offset + 80].decode("ascii")
        if card[:8].strip() == "END":
            break
        if card[8:10] == "= ":
            values[card[:8].strip()] = card[10:].split("/", 1)[0].strip().strip("'").strip()
    else:
        raise ValueError("Missing FITS extension terminator")
    expected = {
        "XTENSION": "BINTABLE", "NAXIS1": str(stride), "NAXIS2": str(12 * NSIDE * NSIDE),
        "NSIDE": str(NSIDE), "ORDERING": "NESTED", "COORDSYS": "GALACTIC", "TFORM1": "1E",
    }
    if stride == 40:
        expected.update({
            "TTYPE1": "I_STOKES", "TUNIT1": "K_CMB", "TTYPE4": "TMASK",
            "TTYPE6": "I_STOKES_INP", "TTYPE9": "TMASKINP",
            **{f"TFORM{i}": "1E" for i in range(2, 11)},
        })
    else:
        expected["TTYPE1"] = "TMASK"
    if not header.startswith(b"SIMPLE  =") or any(values.get(k) != v for k, v in expected.items()):
        raise ValueError("Unexpected Planck PR3 FITS header")


def rows(url, stride, header_size, total, digest):
    check_header(read_range(url, 0, header_size, total), stride)
    data = read_range(url, header_size + FIRST * stride, COUNT * stride, total)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Source range has changed in {url}")
    return data


def spread(v):
    """Place the seven low bits of v in even bit positions."""
    return sum(((v >> i) & 1) << (2 * i) for i in range(7))


def pack(source, common, inpainting):
    """Copy I_STOKES bit patterns straight from FITS into a little-endian raster."""
    if (len(source), len(common), len(inpainting)) != (40 * COUNT, 4 * COUNT, 4 * COUNT):
        raise ValueError("Unexpected source or mask length")
    field = bytearray(COUNT * 4)
    for y in range(SIDE):
        for x in range(SIDE):
            # The positive HEALPix face axes point up and right in this raster.
            i = spread(SIDE - 1 - y) | (spread(x) << 1)
            row = 40 * i
            kelvin, = struct.unpack_from(">f", source, row)
            checks = (
                struct.unpack_from(">f", source, row + 12)[0],
                struct.unpack_from(">f", source, row + 32)[0],
                struct.unpack_from(">f", common, 4 * i)[0],
                struct.unpack_from(">f", inpainting, 4 * i)[0],
            )
            if not math.isfinite(kelvin) or kelvin < -1e20 or any(m != 1 for m in checks):
                raise ValueError(f"Invalid or masked HEALPix pixel {FIRST + i}")
            target = 4 * (y * SIDE + x)
            field[target:target + 4] = source[row:row + 4][::-1]
    return field


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare with the local asset without writing")
    args = parser.parse_args()
    source = rows(SOURCE, 40, 8640, 2013312960, SOURCE_SHA256)
    common = rows(COMMON, 4, 5760, 201335040, MASK_SHA256)
    inpainting = rows(INPAINTING, 4, 5760, 201335040, MASK_SHA256)
    field = pack(source, common, inpainting)
    if hashlib.sha256(field).hexdigest() != FIELD_SHA256:
        raise ValueError("The field differs from the verified native raster")
    if args.check:
        if OUTPUT.read_bytes() != field:
            raise ValueError("The packaged field differs from the verified extraction")
    else:
        OUTPUT.write_bytes(field)
    print(f"{OUTPUT.name}   {COUNT} unmasked pixels   {len(field)} bytes   SHA256 {FIELD_SHA256}")


if __name__ == "__main__":
    main()
