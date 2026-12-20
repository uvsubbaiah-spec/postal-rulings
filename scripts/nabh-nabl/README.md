# CGHS NABH and NABL mapping

Builds the `acc` section of `cghs-hospitals.json`. NABH certificates come from the nabh.co directory and its certificate PDFs. NABL labs come from the nabl-india.org labs directory.

## Requirements
- Python 3
- `pdftotext` (poppler) on the PATH

## Run order (from this folder)
1. `python fetch_server.py` writes `server_rows.json`. It reads the endpoint from `config.json` at the repo root.
2. `python crawl.py 870` crawls the nabh.co directory (870 pages) into `pages/`.
3. `python crawl_nabl.py 469` crawls the NABL labs directory into `nabl_pages/`. The script uses a WordPress nonce (`NONCE`). If the crawl fails, copy a fresh `data-nonce` value from https://nabl-india.org/lab-accreditation/ into the script.
4. `python run_match.py nabh` writes `m3_nabh.json`. Then `python run_match.py nabl` writes `m3_nabl.json`.
5. `python make_pdf_list.py` writes `nabh_pdf_list.json`.
6. `python pdf_validity.py nabh_pdf_list.json` downloads about 2,000 certificate PDFs and writes `validity.json`. It takes roughly 40 to 60 minutes and deletes each PDF after reading it. It resumes from where it stopped.
7. `python build_acc.py` writes `cghs-hospitals.with-acc.json`. Check it, then copy it over `cghs-hospitals.json` at the repo root.
8. `patch_apps.py` adds the mapping helpers to `cozy.html`, `fireside.html` and `sapphire.html`. It skips files that already have them. It has already been applied, so it is kept for reference.

## Known limits
- Hospitals are matched by name, state, city and address. Ambiguous matches are left out.
- Some nabh.co entries link to a CGHS letter rather than the certificate, and that letter carries no validity date. These show "validity not published".
- Certificates with a voluntary withdrawal are not shown as NABH.
- The cached outputs (`pages/`, `nabl_pages/`, `certs/`, `validity.json`, `m3_*.json` and similar) are listed in `.gitignore`.
