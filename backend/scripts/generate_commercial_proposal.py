import sys
import json
import os
import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH

from docx.shared import Pt
from docx.oxml.ns import qn

def format_rupee(amount):
    try:
        if amount is None or str(amount).strip() == '':
            return '₹ 0'
        # Parse the amount safely, removing commas, Rs, etc.
        amount_str = str(amount).replace(',', '').replace('₹', '').replace('Rs.', '').replace('Rs', '').strip()
        num = float(amount_str)
        # Format as Indian Rupee
        s, *d = str(num).partition(".")
        r = ",".join([s[x-2:x] for x in range(-3, -len(s), -2)][::-1] + [s[-3:]])
        return f"₹ {r}"
    except (ValueError, TypeError):
        return str(amount)

def safe_float(val, default=0.0):
    try:
        if val is None or str(val).strip() == '':
            return default
        val_str = str(val).replace(',', '').replace('₹', '').replace('Rs.', '').replace('Rs', '').strip()
        return float(val_str)
    except (ValueError, TypeError):
        return default

def set_run_font(run, font_name="Aptos", size_pt=10, bold=None, italic=None, underline=None, color=None):
    if font_name is not None:
        run.font.name = font_name
    if size_pt is not None:
        run.font.size = Pt(size_pt)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if underline is not None:
        run.underline = underline
    
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.get_or_add_rFonts()
    if font_name is not None:
        rFonts.set(qn('w:ascii'), font_name)
        rFonts.set(qn('w:hAnsi'), font_name)
        rFonts.set(qn('w:cs'), font_name)
        rFonts.set(qn('w:eastAsia'), font_name)
    if color is not None:
        w_color = rPr.find(qn('w:color'))
        if w_color is None:
            w_color = rPr.makeelement(qn('w:color'))
            rPr.append(w_color)
        w_color.set(qn('w:val'), color)

def ensure_uniform_font(doc, target_font="Aptos"):
    def is_reddish(val):
        if not val:
            return False
        val = str(val).upper().replace('#', '').strip()
        if val in ['RED', 'CRIMSON', 'FIREBRICK', 'DARKRED']:
            return True
        if len(val) == 6:
            try:
                r = int(val[0:2], 16)
                g = int(val[2:4], 16)
                b = int(val[4:6], 16)
                return r > 150 and g < 100 and b < 100
            except ValueError:
                return False
        return False

    def fix_run(r, force_black=False):
        r.font.name = target_font
        rPr = r._element.get_or_add_rPr()
        rFonts = rPr.get_or_add_rFonts()
        rFonts.set(qn('w:ascii'), target_font)
        rFonts.set(qn('w:hAnsi'), target_font)
        rFonts.set(qn('w:cs'), target_font)
        rFonts.set(qn('w:eastAsia'), target_font)

        w_color = rPr.find(qn('w:color'))
        if force_black:
            if w_color is None:
                w_color = rPr.makeelement(qn('w:color'))
                rPr.append(w_color)
            w_color.set(qn('w:val'), '000000')
        elif w_color is not None:
            c_val = w_color.get(qn('w:val'))
            if is_reddish(c_val):
                w_color.set(qn('w:val'), '000000')

    for p in doc.paragraphs:
        for r in p.runs:
            fix_run(r)

    for t in doc.tables:
        for ri, row in enumerate(t.rows):
            for c in row.cells:
                for p in c.paragraphs:
                    for r in p.runs:
                        rPr = r._element.rPr
                        w_color = rPr.find(qn('w:color')) if rPr is not None else None
                        c_val = w_color.get(qn('w:val')) if w_color is not None else None
                        # Don't force white header text to black
                        if c_val and c_val.upper() in ['FFFFFF', 'WHITE']:
                            fix_run(r, force_black=False)
                        else:
                            # For content rows (ri > 0) or any reddish color, force to pure black
                            force_black = (ri > 0) or (c_val is not None and is_reddish(c_val))
                            fix_run(r, force_black=force_black)

    for s in doc.sections:
        if s.header:
            for p in s.header.paragraphs:
                for r in p.runs:
                    fix_run(r)
        if s.footer:
            for p in s.footer.paragraphs:
                for r in p.runs:
                    fix_run(r)

def generate_proposal(data_json):
    if data_json.endswith('.json') and os.path.isfile(data_json):
        with open(data_json, 'r') as f:
            data = json.load(f)
    else:
        data = json.loads(data_json)
    
    template_path = data.get('template_path', '/Users/yashgupta/IEX-Dashboard/commercial_proposal_template.docx')
    output_path = data.get('output_path', '/Users/yashgupta/IEX-Dashboard/generated_proposal.docx')
    
    doc = docx.Document(template_path)
    
    # 1. Update Title Paragraph P2
    client_name = data.get('client_name') or data.get('industry_name') or 'CLIENT'
    connectivity_str = str(data.get('connectivity') or data.get('voltage_level') or '11 kV')
    
    def remove_highlight(run):
        rPr = run._element.rPr
        if rPr is not None:
            highlights = rPr.xpath('./w:highlight')
            for hl in highlights:
                rPr.remove(hl)

    def replace_in_text(text):
        if not text: return text
        if 'XXXXXXXXXXXXX' in text:
            text = text.replace('XXXXXXXXXXXXX', client_name.upper())
        if '33KV' in text:
            text = text.replace('33KV', connectivity_str.upper())
        if '33 KV' in text:
            text = text.replace('33 KV', connectivity_str.upper())
        if '33kV' in text:
            text = text.replace('33kV', connectivity_str)
        return text

    for p in doc.paragraphs:
        for run in p.runs:
            remove_highlight(run)
            if run.text:
                run.text = replace_in_text(run.text)
        
    for t in doc.tables:
        for r in t.rows:
            for c in r.cells:
                for p in c.paragraphs:
                    for run in p.runs:
                        remove_highlight(run)
                        if run.text:
                            run.text = replace_in_text(run.text)

    # Helper function to set cell text with centered alignment and uniform font
    def set_cell_value(cell, text, bold=False, italic=False, align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10, color="000000"):
        cell._element.clear_content()
        p = cell.add_paragraph()
        p.alignment = align
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        run = p.add_run(str(text))
        set_run_font(run, font_name="Aptos", size_pt=size_pt, bold=bold, italic=italic, color=color)

    # 2. Update Table 0 (Facility Parameters: Sanctioned Load, Connectivity, DISCOM Name, Feeder Type)
    if len(doc.tables) > 0:
        t0 = doc.tables[0]
        if len(t0.rows) > 1:
            r1 = t0.rows[1].cells
            sanctioned_load_raw = str(data.get('sanctioned_load') or data.get('sanctioned_load_kw') or '').strip()
            import re
            m_kva = re.match(r'^([\d.]+)\s*kva$', sanctioned_load_raw, re.IGNORECASE)
            m_kw = re.match(r'^([\d.]+)\s*kw$', sanctioned_load_raw, re.IGNORECASE)
            m_mw = re.match(r'^([\d.]+)\s*mw$', sanctioned_load_raw, re.IGNORECASE)
            
            if m_kva:
                kva_val = float(m_kva.group(1))
                mw_val = round((kva_val * 0.9) / 1000.0, 3)
                sanctioned_load = f"{mw_val:g} MW"
            elif m_kw:
                kw_val = float(m_kw.group(1))
                mw_val = round(kw_val / 1000.0, 3)
                sanctioned_load = f"{mw_val:g} MW"
            elif m_mw:
                mw_val = round(float(m_mw.group(1)), 3)
                sanctioned_load = f"{mw_val:g} MW"
            else:
                try:
                    num_val = float(sanctioned_load_raw)
                    if num_val >= 10:
                        # Indian DISCOM load is in kVA: convert using 0.9 * kva / 1000
                        mw_val = round((num_val * 0.9) / 1000.0, 3)
                        sanctioned_load = f"{mw_val:g} MW"
                    elif num_val > 0:
                        mw_val = round(num_val, 3)
                        sanctioned_load = f"{mw_val:g} MW"
                    else:
                        sanctioned_load = '0.9 MW'
                except ValueError:
                    sanctioned_load = sanctioned_load_raw if sanctioned_load_raw else '0.9 MW'
            set_cell_value(r1[0], sanctioned_load, bold=True, size_pt=10)
            set_cell_value(r1[1], str(data.get('connectivity') or data.get('voltage_level') or '11 kV'), bold=True, size_pt=10)
            set_cell_value(r1[2], str(data.get('discom_name') or data.get('discom') or 'DISCOM'), bold=True, size_pt=10)
            set_cell_value(r1[3], str(data.get('feeder_type') or 'Dedicated Feeder'), bold=True, size_pt=10)

    # 3. Update Table 3 (Pricing/BOQ Table)
    if len(doc.tables) > 3:
        t3 = doc.tables[3]
        
        # Calculate totals
        c_supply = safe_float(data.get('abt_supply_cost'), 450000)
        c_service = safe_float(data.get('abt_service_cost'), 350000)
        c_liaison = safe_float(data.get('utility_liaisoning_cost'), 300000)
        c_total_abt = c_supply + c_service + c_liaison
        # Bank guarantee default: 0.9 * sanctioned load in kVA * 150 (i.e. MW value * 150000)
        default_bg = 135000
        try:
            raw_s = str(data.get('sanctioned_load') or data.get('sanctioned_load_kw') or sanctioned_load).strip()
            m_k = re.match(r'^([\d.]+)\s*kva$', raw_s, re.IGNORECASE)
            m_w = re.match(r'^([\d.]+)\s*kw$', raw_s, re.IGNORECASE)
            m_m = re.match(r'^([\d.]+)\s*mw$', raw_s, re.IGNORECASE)
            if m_k:
                default_bg = round(float(m_k.group(1)) * 0.9 * 150)
            elif m_w:
                default_bg = round((float(m_w.group(1)) / 1000.0) * 150000)
            elif m_m:
                default_bg = round(float(m_m.group(1)) * 150000)
            else:
                m_num = re.match(r'^([\d.]+)', raw_s)
                if m_num:
                    val = float(m_num.group(1))
                    if val >= 10:
                        default_bg = round(val * 0.9 * 150)
                    else:
                        default_bg = round(val * 150000)
        except Exception:
            default_bg = 135000
        c_bg = safe_float(data.get('bank_guarantee_cost'), default_bg)
        
        c_iex = safe_float(data.get('iex_annual_fee'), 100000)
        c_upsldc_annual = safe_float(data.get('upsldc_annual_registration') or data.get('upsldc_annual_fee'), 15000)
        c_noc = safe_float(data.get('sldc_monthly_noc'), 7000)
        c_st11 = safe_float(data.get('st11_settlement'), 25000)
        c_total_recurring = c_iex + c_upsldc_annual + c_noc + c_st11
        
        tm = str(data.get('trading_margin', '2p/kWh'))
        pf = str(data.get('platform_fee', '2p/kWh'))
        vs = str(data.get('value_share', '15%'))
        if not vs.endswith('%'): vs += '%'
        smart = safe_float(data.get('smart_metering_infra'), 125000)

        # Ensure UPSLDC Annual Registration row exists in t3
        has_upsldc_annual = any('UPSLDC Annual Registration' in r.cells[1].text for r in t3.rows if len(r.cells) > 1)
        if not has_upsldc_annual:
            import copy
            iex_idx = None
            for idx, r in enumerate(t3.rows):
                if len(r.cells) > 1 and 'IEX Annual Membership Fees' in r.cells[1].text:
                    iex_idx = idx
                    break
            if iex_idx is not None:
                iex_row = t3.rows[iex_idx]
                new_tr = copy.deepcopy(iex_row._tr)
                iex_row._tr.addnext(new_tr)
                new_row = docx.table._Row(new_tr, t3)
                set_cell_value(new_row.cells[0], '3.2', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10)
                set_cell_value(new_row.cells[1], 'UPSLDC Annual Registration', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10)
                set_cell_value(new_row.cells[2], 'Lot', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10)
                set_cell_value(new_row.cells[3], 'Annual', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10)
                set_cell_value(new_row.cells[4], format_rupee(c_upsldc_annual), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)

        # Renumber subsequent recurring rows
        for r in t3.rows:
            if len(r.cells) > 1:
                if 'UPSLDC Monthly NOC Charges' in r.cells[1].text:
                    set_cell_value(r.cells[0], '3.3', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10)
                elif 'Bill Settlement' in r.cells[1].text:
                    set_cell_value(r.cells[0], '3.4', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10)

        # Update pricing across rows by matching label
        for r in t3.rows:
            if len(r.cells) < 2:
                continue
            r_label = r.cells[1].text.strip()
            if 'ABT Metering Setup' in r_label and len(r.cells) > 4:
                set_cell_value(r.cells[-1], format_rupee(c_total_abt), bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Supply:' in r_label:
                supply_cell = r.cells[1]
                indoor_count = data.get('indoor_ctpt_count')
                remove_outdoor = data.get('remove_outdoor_supply')
                for p in supply_cell.paragraphs:
                    for run_item in p.runs:
                        if 'Supply:' in run_item.text:
                            run_item.underline = True
                            set_run_font(run_item, font_name="Aptos", size_pt=10, underline=True)
                        if indoor_count and 'Indoor Meter Cubical' in run_item.text:
                            run_item.text = run_item.text.replace('1 Nos.', indoor_count)
                        elif indoor_count and '1 Nos.' in run_item.text and 'Outdoor' not in run_item.text and 'Indoor' not in run_item.text:
                            run_item.text = run_item.text.replace('1 Nos.', indoor_count)
                        if remove_outdoor and 'Outdoor CT/PT Unit' in run_item.text:
                            run_item.text = ''
                set_cell_value(r.cells[-1], format_rupee(c_supply), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Installation, Commissioning, Testing & Sealing' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_service), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Utility Liaisoning & Consultancy' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_liaison), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'SLDC Security Deposit (Refundable)' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_bg), bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'UPSLDC Bank Guarantee' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_bg), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Fixed Recurring Charges' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_total_recurring), bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'IEX Annual Membership Fees' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_iex), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'UPSLDC Annual Registration' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_upsldc_annual), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'UPSLDC Monthly NOC Charges' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_noc), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Bill Settlement' in r_label:
                set_cell_value(r.cells[-1], format_rupee(c_st11), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Probus Trading Margin' in r_label:
                set_cell_value(r.cells[-1], tm, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Probus Platform Fees' in r_label:
                set_cell_value(r.cells[-1], pf, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Probus Value Share' in r_label:
                set_cell_value(r.cells[-1], vs, align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)
            elif 'Smart Metering Infra' in r_label:
                set_cell_value(r.cells[-1], format_rupee(smart), align=WD_ALIGN_PARAGRAPH.RIGHT, size_pt=10)

    # 4. Update Terms & Conditions Table
    for t in doc.tables:
        table_text = ' '.join(c.text for row in t.rows for cell in row.cells)
        if 'Terms & Conditions' in table_text:
            smart_payment_term = str(data.get('smart_metering_infra_payment_term', '100% Advance against PO/PI'))
            has_consumer_scope = any('Consumer Scope' in c.text for row in t.rows for c in row.cells)
            for ri, row in enumerate(t.rows):
                if ri > 0:
                    for cell in row.cells:
                        for p in cell.paragraphs:
                            for r in p.runs:
                                rPr = r._element.get_or_add_rPr()
                                w_color = rPr.find(qn('w:color'))
                                if w_color is None:
                                    w_color = rPr.makeelement(qn('w:color'))
                                    rPr.append(w_color)
                                w_color.set(qn('w:val'), '000000')

                    if len(row.cells) > 1:
                        cell_label = row.cells[1].text
                        if 'Supply of ABT Metering Setup' in cell_label:
                            set_cell_value(row.cells[-1], "60% Advance against PO/PI\n40% At the time of dispatch", italic=True, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                        elif 'Fixed Recurring Charges' in cell_label:
                            set_cell_value(row.cells[1], 'Fixed Recurring Charges (S. No. 3.1 to 3.4)', italic=True, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                        elif 'Probus Fees' in cell_label:
                            set_cell_value(row.cells[1], 'Probus Fees (S. No. 4.1 to 4.3)', italic=True, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                        elif 'Prolt Energy Smart Metering' in cell_label:
                            set_cell_value(row.cells[1], 'Prolt Energy Smart Metering Infra (S. No. 4.4)', italic=True, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                            set_cell_value(row.cells[-1], smart_payment_term, italic=True, align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                        elif 'Consumer Scope' in cell_label:
                            set_cell_value(row.cells[0], '10', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10, color="000000")
                            set_cell_value(row.cells[1], 'Consumer Scope', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                            set_cell_value(row.cells[-1], 'Any Additional Cost towards any further technical installation or clearances as instructed by distribution licensee/ UPPTCL/ SLDC/ UPERC for making Open Access feasible shall be borne by the consumer on actuals. Also, all charges related to foundation / any civil work shall be borne by the consumer.', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")

            if not has_consumer_scope:
                import copy
                last_row = t.rows[-1]
                new_tr = copy.deepcopy(last_row._tr)
                last_row._tr.addnext(new_tr)
                new_row = docx.table._Row(new_tr, t)
                set_cell_value(new_row.cells[0], '10', align=WD_ALIGN_PARAGRAPH.CENTER, size_pt=10, color="000000")
                set_cell_value(new_row.cells[1], 'Consumer Scope', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")
                set_cell_value(new_row.cells[-1], 'Any Additional Cost towards any further technical installation or clearances as instructed by distribution licensee/ UPPTCL/ SLDC/ UPERC for making Open Access feasible shall be borne by the consumer on actuals. Also, all charges related to foundation / any civil work shall be borne by the consumer.', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=10, color="000000")

    # Enforce uniform Aptos font across the entire document
    ensure_uniform_font(doc, target_font="Aptos")

    # 5. Format the last page (remove header, set 0 margins, stretch image)
    try:
        import copy
        from docx.oxml.ns import qn
        from docx.shared import Cm
        
        body = doc._element.body
        doc_sectPr = body.sectPr
        
        sectPr1 = copy.deepcopy(doc_sectPr)
        
        img_idx = -1
        for i in range(len(doc.paragraphs)-1, -1, -1):
            if list(doc.paragraphs[i]._element.iter(qn('w:drawing'))):
                img_idx = i
                break
                
        if img_idx > 0:
            p_prev = doc.paragraphs[img_idx - 1]._element
            pPr = p_prev.get_or_add_pPr()
            if pPr.find(qn('w:sectPr')) is None:
                pPr.append(sectPr1)
            
            sec2 = doc.sections[-1]
            sec2.top_margin = Cm(0)
            sec2.bottom_margin = Cm(0)
            sec2.left_margin = Cm(0)
            sec2.right_margin = Cm(0)
            
            for header_ref in doc_sectPr.findall(qn('w:headerReference')):
                doc_sectPr.remove(header_ref)
            for footer_ref in doc_sectPr.findall(qn('w:footerReference')):
                doc_sectPr.remove(footer_ref)
                
            img_para = doc.paragraphs[img_idx]._element
            for drawing in img_para.iter(qn('w:drawing')):
                wp_anchor = drawing.find(qn('wp:anchor'))
                wp_inline = drawing.find(qn('wp:inline'))
                
                target = wp_anchor if wp_anchor is not None else wp_inline
                if target is not None:
                    ext = target.find(qn('wp:extent'))
                    if ext is not None:
                        ext.set('cx', '7562448') 
                        ext.set('cy', '10689336')
                        
                    for xfrm in target.xpath('.//*[local-name()="xfrm"]'):
                        ext2 = xfrm.xpath('./*[local-name()="ext"]')
                        if ext2:
                            ext2[0].set('cx', '7562448')
                            ext2[0].set('cy', '10689336')
    except Exception as e:
        print(f"Warning: Could not format last page - {e}")

    if os.path.dirname(output_path):
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
    doc.save(output_path)

    print(f"Successfully generated commercial proposal at {output_path}")

if __name__ == '__main__':
    if len(sys.argv) > 1:
        generate_proposal(sys.argv[1])
    else:
        print("No input json provided")
