import sys
import json
import io
import re
import ssl
import urllib.request
import pdfplumber

def clean_val(val):
    if not val:
        return 0.0
    val_str = str(val).replace(',', '').replace(' ', '').strip()
    try:
        return float(val_str)
    except Exception:
        return 0.0

def parse_from_text(text):
    # Regex fallback looking for "Total <float> <float> <float>"
    match = re.search(r'Total\s+([\d\.\,]+)\s+([\d\.\,]+)\s+([\d\.\,]+)', text, re.IGNORECASE)
    if match:
        inter_val = clean_val(match.group(1))
        intra_val = clean_val(match.group(2))
        injection_val = clean_val(match.group(3))
        has_traded = (intra_val > 0.000001 or injection_val > 0.000001)
        return {
            "success": True,
            "intraStateSchedule": intra_val,
            "draweeGrossInjection": injection_val,
            "interStateSchedule": inter_val,
            "hasTraded": has_traded
        }
    
    return {
        "success": False,
        "intraStateSchedule": 0.0,
        "draweeGrossInjection": 0.0,
        "hasTraded": False,
        "note": "Total row not detected in page 1 text"
    }

def parse_pdf_from_bytes(pdf_bytes):
    try:
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            if len(pdf.pages) == 0:
                return {"success": False, "error": "Empty PDF"}
            
            # Check 1st page only (Page index 0) - NEVER stores file to disk
            page1 = pdf.pages[0]
            tables = page1.extract_tables()
            if not tables:
                # Fallback to text parsing
                text = page1.extract_text() or ""
                return parse_from_text(text)
            
            # Look for the day-wise transaction table
            for table in tables:
                if not table or len(table) < 2:
                    continue
                
                header_idx = -1
                intra_col_idx = -1
                injection_col_idx = -1
                inter_col_idx = -1
                total_share_col_idx = -1

                for r_idx, row in enumerate(table):
                    row_text = " ".join([str(c or "").lower() for c in row])
                    if "schedule" in row_text or "injection" in row_text or "drawee" in row_text:
                        header_idx = r_idx
                        for c_idx, cell in enumerate(row):
                            cell_clean = re.sub(r'\s+', ' ', str(cell or "").lower())
                            if "intra-state" in cell_clean or "intra state" in cell_clean:
                                intra_col_idx = c_idx
                            elif "injection" in cell_clean or "actual gross" in cell_clean:
                                injection_col_idx = c_idx
                            elif "inter-state" in cell_clean or "inter state" in cell_clean:
                                inter_col_idx = c_idx
                            elif "total share" in cell_clean:
                                total_share_col_idx = c_idx
                        break
                
                if header_idx != -1:
                    # Default column indices for standard 6-column UPSLDC format:
                    # [0: Date, 1: Inter-state, 2: Intra-state, 3: Injection, 4: Total Share, 5: Total After Losses]
                    if intra_col_idx == -1 and len(table[0]) >= 4:
                        intra_col_idx = 2
                    if injection_col_idx == -1 and len(table[0]) >= 4:
                        injection_col_idx = 3

                    # Search for the "Total" row from the bottom up
                    for row in reversed(table):
                        first_cell = str(row[0] or "").strip().lower()
                        if "total" in first_cell:
                            intra_val = clean_val(row[intra_col_idx]) if (intra_col_idx != -1 and intra_col_idx < len(row)) else 0.0
                            injection_val = clean_val(row[injection_col_idx]) if (injection_col_idx != -1 and injection_col_idx < len(row)) else 0.0
                            inter_val = clean_val(row[inter_col_idx]) if (inter_col_idx != -1 and inter_col_idx < len(row)) else 0.0
                            total_share_val = clean_val(row[total_share_col_idx]) if (total_share_col_idx != -1 and total_share_col_idx < len(row)) else 0.0

                            # OPTION B: Traded if either Intra-state schedule > 0 or Gross Injection (B) > 0
                            has_traded = (intra_val > 0.000001 or injection_val > 0.000001)

                            return {
                                "success": True,
                                "intraStateSchedule": intra_val,
                                "draweeGrossInjection": injection_val,
                                "interStateSchedule": inter_val,
                                "totalShare": total_share_val,
                                "hasTraded": has_traded
                            }

            return parse_from_text(page1.extract_text() or "")
    except Exception as e:
        return {"success": False, "error": str(e), "intraStateSchedule": 0.0, "draweeGrossInjection": 0.0, "hasTraded": False}

def process_url(pdf_url):
    try:
        # Ignore SSL errors for UPSLDC
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        req = urllib.request.Request(
            pdf_url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)"
            }
        )
        with urllib.request.urlopen(req, context=ctx, timeout=25) as response:
            content = response.read()
            # IN-MEMORY: content is parsed directly and never written to disk
            result = parse_pdf_from_bytes(content)
            result["pdfUrl"] = pdf_url
            return result
    except Exception as e:
        return {"success": False, "error": str(e), "pdfUrl": pdf_url}

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No input provided"}))
        sys.exit(1)
    
    target = sys.argv[1]
    if target == "--stdin":
        # Read raw PDF binary from stdin
        pdf_bytes = sys.stdin.buffer.read()
        res = parse_pdf_from_bytes(pdf_bytes)
        print(json.dumps(res))
        sys.exit(0)
    elif target.startswith("["):
        try:
            urls = json.loads(target)
            results = [process_url(u) for u in urls]
            print(json.dumps(results))
            sys.exit(0)
        except Exception as e:
            print(json.dumps({"error": str(e)}))
            sys.exit(1)
    else:
        res = process_url(target)
        print(json.dumps(res))
