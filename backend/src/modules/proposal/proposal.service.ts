import fs from 'fs';
import path from 'path';
import os from 'os';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
// @ts-ignore
import ImageModule from 'docxtemplater-image-module-free';
import { ChartGeneratorService } from './chartGenerator.service';
import { execFileSync } from 'child_process';

function formatRupee(val: any): string {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number') {
    const parts = val.toFixed(2).split('.');
    const s = parts[0];
    const d = parts[1];
    let r = '';
    for (let i = s.length - 1, count = 0; i >= 0; i--, count++) {
      if (count === 3 || (count > 3 && (count - 3) % 2 === 0)) {
        r = ',' + r;
      }
      r = s[i] + r;
    }
    return '₹' + r + '.' + d;
  }
  const str = String(val).trim();
  if (str.startsWith('₹')) return str;
  const num = parseFloat(str.replace(/,/g, '').replace(/₹/g, '').replace(/\/kWh/g, '').replace(/%/g, ''));
  if (!isNaN(num)) return formatRupee(num);
  return str;
}

export class ProposalService {
  public async generateProposal(clientData: any, type: 'technical' | 'commercial' | 'default' = 'default'): Promise<Buffer> {
    if (type === 'commercial') {
      const templatePath = fs.existsSync(path.join(__dirname, '../../../assets/templates/COMMERCIAL PROPOSAL_33KV.docx'))
        ? path.join(__dirname, '../../../assets/templates/COMMERCIAL PROPOSAL_33KV.docx')
        : (fs.existsSync(path.join(__dirname, '../../../assets/templates/commercial_proposal_template.docx')) 
            ? path.join(__dirname, '../../../assets/templates/commercial_proposal_template.docx')
            : path.join(__dirname, '../../../assets/templates/commercial_proposal_template.docx'));

      if (!fs.existsSync(templatePath)) {
        throw new Error(`Template file not found at ${templatePath}`);
      }

      // Dynamic Defaults Logic
      const state = String(clientData.state || '').trim().toUpperCase();
      const discom = String(clientData.discom_name || clientData.discom || '').trim().toUpperCase();
      const voltage = String(clientData.connectivity || clientData.voltage_level || clientData.voltageLevel || '').trim().toUpperCase();
      
      let defaultSupply = 450000;
      let defaultService = 350000;
      let defaultLiaison = 300000;
      let defaultSmart = 125000;
      let indoorCount = "1 Nos.";
      let removeOutdoorSupply = false;

      if (state === 'UP') {
        defaultLiaison = 395000;
        defaultSmart = 170000;
        
        if (voltage.includes('33') && (voltage.includes('KV') || voltage.includes('K V'))) {
          if (discom.includes('NPCL')) {
            defaultSupply = 845000;
            defaultService = 358000;
            indoorCount = "2 Nos.";
            removeOutdoorSupply = true;
          } else {
            defaultSupply = 745000;
            defaultService = 358000;
          }
        } else { // 11kV (All Discoms)
          defaultSupply = 565000;
          defaultService = 338000;
        }
      }

      clientData.abt_supply_cost = clientData.abt_supply_cost || defaultSupply;
      clientData.abt_service_cost = clientData.abt_service_cost || defaultService;
      clientData.utility_liaisoning_cost = clientData.utility_liaisoning_cost || defaultLiaison;
      clientData.smart_metering_infra = clientData.smart_metering_infra || defaultSmart;
      clientData.upsldc_annual_registration = clientData.upsldc_annual_registration || 15000;
      clientData.indoor_ctpt_count = indoorCount;
      clientData.remove_outdoor_supply = removeOutdoorSupply;

      // Execute Python script to generate the document
      try {
        const scriptPath = path.join(__dirname, '../../../scripts/generate_commercial_proposal.py');
        const tmpDir = os.tmpdir();
        const tmpOutputPath = path.join(tmpDir, `commercial_proposal_${Date.now()}.docx`);
        const payload = { ...clientData, template_path: templatePath, output_path: tmpOutputPath };
        
        const tmpInputPath = path.join(tmpDir, `commercial_payload_${Date.now()}.json`);
        fs.writeFileSync(tmpInputPath, JSON.stringify(payload), 'utf8');

        const pythonExecutable = fs.existsSync(path.join(__dirname, '../../../venv/bin/python'))
          ? path.join(__dirname, '../../../venv/bin/python')
          : 'python3';

        execFileSync(pythonExecutable, [scriptPath, tmpInputPath], { encoding: 'utf-8' });
        
        try { fs.unlinkSync(tmpInputPath); } catch (e) {}

        if (fs.existsSync(tmpOutputPath)) {
          const buf = fs.readFileSync(tmpOutputPath);
          try { fs.unlinkSync(tmpOutputPath); } catch (e) {}
          return buf;
        }
      } catch (pythonErr: any) {
        console.warn('Python script execution failed, falling back to Node PizZip:', pythonErr.stderr || pythonErr.message);
        // Do not throw here so the fallback Node logic can execute
      }

      // Fallback: Pure Node.js PizZip template replacement
      function setLastCellText(rowXml: string, newText: string, isBold?: boolean) {
        let cells = rowXml.split('</w:tc>');
        if (cells.length > 1) {
          const lastIdx = cells.length - 2;
          const boldXml = isBold ? '<w:b/><w:bCs/>' : '';
          const cellContent = `<w:pPr><w:jc w:val="center"/><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos" w:cs="Arial"/>${boldXml}<w:sz w:val="20"/><w:szCs w:val="20"/><w:color w:val="000000"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos" w:cs="Arial"/>${boldXml}<w:sz w:val="20"/><w:szCs w:val="20"/><w:color w:val="000000"/></w:rPr><w:t>${newText}</w:t></w:r>`;
          cells[lastIdx] = cells[lastIdx].replace(/<w:p\b[^>]*>[\s\S]*<\/w:p>/, `<w:p>${cellContent}</w:p>`);
        }
        return cells.join('</w:tc>');
      }

      const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));
      let xml = zip.file('word/document.xml')?.asText() || '';

      // 1. Remove all yellow highlights in entire XML
      xml = xml.replace(/<w:highlight [^/>]*\/>/g, '');

      // Sanitize any red color tags across entire XML to black
      xml = xml.replace(/<w:color\b[^>]*w:val="(?:FF0000|C00000|ED1C24|EE0000|EF1B23|EC2330|EF1717|red|crimson)"[^>]*\/>/gi, '<w:color w:val="000000"/>');

      // 2. Title Paragraph P2
      const clientName = (clientData.client_name || clientData.industry_name || clientData.clientName || 'CLIENT').toUpperCase();
      xml = xml.replace(/XXXXXXXXXXXXX/g, clientName);

      // 3. Process Tables
      const tblRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>/g;
      let tableIndex = 0;
      xml = xml.replace(tblRegex, (match) => {
        const currentIdx = tableIndex++;
        let rows = match.split('</w:tr>');

        if (currentIdx === 0) {
          if (rows.length > 1) {
            let cells = rows[1].split('</w:tc>');
            if (cells.length >= 4) {
              let loadVal = String(clientData.sanctioned_load || clientData.sanctioned_load_kw || clientData.sanctionedLoadKw || '0.9 MW').trim();
              if (/^[\d.]+\s*kva$/i.test(loadVal)) {
                const parsedNum = parseFloat(loadVal);
                if (!isNaN(parsedNum) && parsedNum > 0) {
                  const mw = Math.round(((parsedNum * 0.9) / 1000) * 1000) / 1000;
                  loadVal = `${mw} MW`;
                }
              } else if (/^[\d.]+\s*kw$/i.test(loadVal)) {
                const parsedNum = parseFloat(loadVal);
                if (!isNaN(parsedNum) && parsedNum > 0) {
                  const mw = Math.round((parsedNum / 1000) * 1000) / 1000;
                  loadVal = `${mw} MW`;
                }
              } else if (/^[\d.]+\s*mw$/i.test(loadVal)) {
                const parsedNum = parseFloat(loadVal);
                if (!isNaN(parsedNum) && parsedNum > 0) {
                  const mw = Math.round(parsedNum * 1000) / 1000;
                  loadVal = `${mw} MW`;
                }
              } else if (/^[\d.]+$/.test(loadVal)) {
                const parsedNum = parseFloat(loadVal);
                if (!isNaN(parsedNum) && parsedNum > 0) {
                  const mw = parsedNum >= 10 ? Math.round(((parsedNum * 0.9) / 1000) * 1000) / 1000 : Math.round(parsedNum * 1000) / 1000;
                  loadVal = `${mw} MW`;
                }
              }
              const connVal = String(clientData.connectivity || clientData.voltage_level || clientData.voltageLevel || '11 kV');
              const discomVal = String(clientData.discom_name || clientData.discom || 'DISCOM');
              const feederVal = String(clientData.feeder_type || 'Dedicated Feeder');

              cells[0] = setLastCellText(cells[0] + '</w:tc>', loadVal, true).replace('</w:tc>', '');
              cells[1] = setLastCellText(cells[1] + '</w:tc>', connVal, true).replace('</w:tc>', '');
              cells[2] = setLastCellText(cells[2] + '</w:tc>', discomVal, true).replace('</w:tc>', '');
              cells[3] = setLastCellText(cells[3] + '</w:tc>', feederVal, true).replace('</w:tc>', '');
              rows[1] = cells.join('</w:tc>');
            }
          }
        } else if (currentIdx === 3) {
          // Table 3 (BOQ)
          const c_supply = Number(clientData.abt_supply_cost) || 450000;
          const c_service = Number(clientData.abt_service_cost) || 350000;
          const c_liaison = Number(clientData.utility_liaisoning_cost) || 300000;
          const c_total_abt = c_supply + c_service + c_liaison;
          let defaultBg = 135000;
          const sLoadRaw = String(clientData.sanctioned_load || clientData.sanctioned_load_kw || clientData.sanctionedLoadKw || '').trim();
          if (/^[\d.]+\s*kva$/i.test(sLoadRaw)) {
            const parsed = parseFloat(sLoadRaw);
            if (!isNaN(parsed) && parsed > 0) {
              defaultBg = Math.round(parsed * 0.9 * 150);
            }
          } else if (/^[\d.]+\s*kw$/i.test(sLoadRaw)) {
            const parsed = parseFloat(sLoadRaw);
            if (!isNaN(parsed) && parsed > 0) {
              defaultBg = Math.round((parsed / 1000) * 150000);
            }
          } else if (/^[\d.]+\s*mw$/i.test(sLoadRaw)) {
            const parsed = parseFloat(sLoadRaw);
            if (!isNaN(parsed) && parsed > 0) {
              defaultBg = Math.round(parsed * 150000);
            }
          } else {
            const mwMatch = sLoadRaw.match(/^([\d.]+)/);
            if (mwMatch) {
              const parsed = parseFloat(mwMatch[1]);
              if (!isNaN(parsed) && parsed > 0) {
                if (parsed >= 10) {
                  defaultBg = Math.round(parsed * 0.9 * 150);
                } else {
                  defaultBg = Math.round(parsed * 150000);
                }
              }
            }
          }
          const c_bg = Number(clientData.bank_guarantee_cost) || defaultBg;
          
          const c_iex = Number(clientData.iex_annual_fee) || 100000;
          const c_upsldc_annual = Number(clientData.upsldc_annual_registration || clientData.upsldc_annual_fee) || 15000;
          const c_noc = Number(clientData.sldc_monthly_noc) || 7000;
          const c_st11 = Number(clientData.st11_settlement) || 25000;
          const c_total_recurring = c_iex + c_upsldc_annual + c_noc + c_st11;
          
          const tm = String(clientData.trading_margin || '2p/kWh');
          const pf = String(clientData.platform_fee || '2p/kWh');
          let vs = String(clientData.value_share || '15%');
          if (!vs.endsWith('%')) vs += '%';
          const smart = Number(clientData.smart_metering_infra) || 125000;

          if (rows[1]) rows[1] = setLastCellText(rows[1], formatRupee(c_total_abt), true);
          if (rows[2]) {
            let row2Str = rows[2];
            if (clientData.indoor_ctpt_count) row2Str = row2Str.replace('1 Nos.', clientData.indoor_ctpt_count);
            if (clientData.remove_outdoor_supply) row2Str = row2Str.replace(/<w:p\b[^>]*>.*?Outdoor CT\/PT.*?<\/w:p>/g, '');
            rows[2] = setLastCellText(row2Str, formatRupee(c_supply), false);
          }
          if (rows[3]) rows[3] = setLastCellText(rows[3], formatRupee(c_service), false);
          if (rows[4]) rows[4] = setLastCellText(rows[4], formatRupee(c_liaison), false);
          
          if (rows[5]) rows[5] = setLastCellText(rows[5], formatRupee(c_bg), true);
          if (rows[6]) rows[6] = setLastCellText(rows[6], formatRupee(c_bg), false);
          
          for (let ri = 0; ri < rows.length; ri++) {
            const rXml = rows[ri];
            if (rXml.includes('Fixed Recurring Charges')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(c_total_recurring), true);
            } else if (rXml.includes('IEX Annual Membership Fees')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(c_iex), false);
            } else if (rXml.includes('UPSLDC Annual Registration')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(c_upsldc_annual), false);
            } else if (rXml.includes('UPSLDC Monthly NOC Charges')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(c_noc), false);
            } else if (rXml.includes('Bill Settlement')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(c_st11), false);
            } else if (rXml.includes('Probus Trading Margin')) {
              rows[ri] = setLastCellText(rows[ri], tm, false);
            } else if (rXml.includes('Probus Platform Fees')) {
              rows[ri] = setLastCellText(rows[ri], pf, false);
            } else if (rXml.includes('Probus Value Share')) {
              rows[ri] = setLastCellText(rows[ri], vs, false);
            } else if (rXml.includes('Smart Metering Infra')) {
              rows[ri] = setLastCellText(rows[ri], formatRupee(smart), false);
            }
          }
          
        } else if (match.includes('Terms &amp; Conditions') || match.includes('Terms & Conditions')) {
          // Terms & Conditions Table
          const paymentTerm = String(clientData.smart_metering_infra_payment_term || '100% Advance against PO/PI');
          for (let i = 0; i < rows.length; i++) {
            if (i > 0) {
              // Ensure all runs in content rows have black color and no red color
              rows[i] = rows[i].replace(/<w:color\b[^>]*w:val="[^"]*"[^>]*\/>/g, '<w:color w:val="000000"/>');
            }
            if (rows[i].includes('Supply of ABT Metering Setup')) {
              rows[i] = rows[i].replace(/40%\s*Advance[^\n<]*[\s\S]*?60%\s*At the time of dispatch/gi, '60% Advance against PO/PI<w:br/>40% At the time of dispatch');
            }
            if (rows[i].includes('Fixed Recurring Charges')) {
              rows[i] = rows[i].replace(/Fixed Recurring Charges\s*\([^)]*\)/g, 'Fixed Recurring Charges (S. No. 3.1 to 3.4)');
            }
            if (rows[i].includes('Probus Fees')) {
              rows[i] = rows[i].replace(/Probus Fees\s*\([^)]*\)/g, 'Probus Fees (S. No. 4.1 to 4.3)');
            }
            if (rows[i].includes('Prolt Energy Smart Metering')) {
              rows[i] = rows[i].replace(/Prolt Energy Smart Metering Infra\s*\([^)]*\)/g, 'Prolt Energy Smart Metering Infra (S. No. 4.4)');
              rows[i] = setLastCellText(rows[i], paymentTerm, false);
            }
          }
        }

        return rows.join('</w:tr>');
      });

      zip.file('word/document.xml', xml);
      return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
    }

    if (type === 'technical') {
      const templatePath = path.join(__dirname, '../../../assets/templates/TECHNICAL PROPOSAL_11KV.docx');
      if (!fs.existsSync(templatePath)) {
          throw new Error(`Template file not found at ${templatePath}`);
      }

      // Generate chart
      if (clientData.monthlyData && clientData.monthlyData.length > 0) {
        try {
          const buf = await ChartGeneratorService.generateSavingsChart(
              clientData.monthlyData,
              clientData.average_monthly_savings ? formatRupee(clientData.average_monthly_savings) : '0',
              clientData.savings_in_words || 'Twenty Five'
          );
          clientData.monthly_savings_chart = buf.toString('base64');
        } catch (error) {
          console.error("Failed to generate monthly_savings_chart:", error);
        }
      }

      // Execute Python script
      try {
        const scriptPath = path.join(__dirname, '../../../scripts/generate_technical_proposal.py');
        const tmpDir = os.tmpdir();
        const tmpOutputPath = path.join(tmpDir, `technical_proposal_${Date.now()}.docx`);
        const payload = { ...clientData, template_path: templatePath, output_path: tmpOutputPath };
        
        const tmpInputPath = path.join(tmpDir, `technical_payload_${Date.now()}.json`);
        fs.writeFileSync(tmpInputPath, JSON.stringify(payload), 'utf8');

        const venvPaths = [
          '/Users/yashgupta/IEX-Dashboard/backend/venv/bin/python',
          path.join(process.cwd(), 'venv/bin/python'),
          path.join(__dirname, '../../../venv/bin/python'),
          path.join(__dirname, '../../../../venv/bin/python')
        ];
        
        let pythonExecutable = 'python3';
        for (const p of venvPaths) {
          if (fs.existsSync(p)) {
            pythonExecutable = p;
            break;
          }
        }

        execFileSync(pythonExecutable, [scriptPath, tmpInputPath], { encoding: 'utf-8', maxBuffer: 1024 * 1024 * 100 });
        
        try { fs.unlinkSync(tmpInputPath); } catch (e) {}

        if (fs.existsSync(tmpOutputPath)) {
          const buf = fs.readFileSync(tmpOutputPath);
          try { fs.unlinkSync(tmpOutputPath); } catch (e) {}
          return buf;
        }
      } catch (pythonErr: any) {
        console.error('Python script execution failed for technical proposal:', pythonErr.stderr || pythonErr.message);
        throw new Error(`Technical proposal generation failed: ${pythonErr.stderr || pythonErr.message}`);
      }
    }

    let templateFilename = type === 'technical' ? 'TECHNICAL PROPOSAL_11KV.docx' : 'commercial_proposal_template.docx';
    const templatePath = path.join(__dirname, '../../../assets/templates/', templateFilename);
    
    if (!fs.existsSync(templatePath)) {
        throw new Error(`Template file not found at ${templatePath}`);
    }

    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);
    
    // Generate all charts (Puppeteer)
    if (clientData.monthlyData && clientData.monthlyData.length > 0) {
      try {
        const buf = await ChartGeneratorService.generateSavingsChart(
            clientData.monthlyData,
            clientData.average_monthly_savings ? formatRupee(clientData.average_monthly_savings) : '0',
            clientData.savings_in_words || 'Twenty Five'
        );
        clientData.monthly_savings_chart = buf.toString('base64');
      } catch (error) {
        console.error("Failed to generate monthly_savings_chart:", error);
      }
    }

    // Generate consumption mix chart
    if (clientData.oaPercentage !== undefined && clientData.discomPercentage !== undefined) {
      try {
        const buf = await ChartGeneratorService.generateConsumptionMixChart(
            clientData.oaPercentage,
            clientData.discomPercentage,
            clientData.oaUnits || 0,
            clientData.discomUnits || 0
        );
        clientData.consumption_mix_chart = buf.toString('base64');
      } catch (error) {
        console.error("Failed to generate consumption_mix_chart:", error);
      }
    }

    // Generate spend comparison chart
    if (clientData.actualSpend !== undefined && clientData.optimizedSpend !== undefined) {
      try {
        const buf = await ChartGeneratorService.generateSpendComparisonChart(
            clientData.actualSpend,
            clientData.optimizedSpend,
            clientData.monthLabel || 'Current Month'
        );
        clientData.spend_comparison_chart = buf.toString('base64');
      } catch (error) {
        console.error("Failed to generate spend_comparison_chart:", error);
      }
    }

    // Generate daily savings chart
    if (clientData.dailyData && clientData.dailyData.length > 0) {
      try {
        const buf = await ChartGeneratorService.generateDailySavingsChart(
            clientData.dailyData,
            clientData.monthLabel || 'Current Month'
        );
        clientData.daily_savings_chart = buf.toString('base64');
      } catch (error) {
        console.error("Failed to generate daily_savings_chart:", error);
      }
    }

    // Generate purchase comparison chart
    if (clientData.recommendedOaPercentage !== undefined && clientData.recommendedDiscomPercentage !== undefined) {
      try {
        const buf = await ChartGeneratorService.generatePurchaseComparisonChart(
            clientData.recommendedOaPercentage,
            clientData.recommendedDiscomPercentage
        );
        clientData.purchase_comparison_chart = buf.toString('base64');
      } catch (error) {
        console.error("Failed to generate purchase_comparison_chart:", error);
      }
    }
    
    const imageOptions = {
        centered: false,
        getImage: (tagValue: any, tagName: string) => {
            if (!tagValue) return false;

            if (typeof tagValue === 'string') {
                const buf = Buffer.from(tagValue, 'base64');
                if (buf.length === 0) return false;
                return buf;
            }
            
            if (Buffer.isBuffer(tagValue)) {
                if (tagValue.length === 0) return false;
                return tagValue;
            }
            return false;
        },
        getSize: (img: any, tagValue: any, tagName: string) => {
            // Different sizes for different chart types
            switch(tagName) {
                case "dashboard_screenshot":
                case "first_insight_screenshot":
                case "second_insight_screenshot":
                    return [600, 450]; // Full dashboard
                case "consumption_mix_chart":
                case "spend_comparison_chart":
                case "purchase_comparison_chart":
                    return [560, 360]; // Pie/doughnut charts
                case "daily_savings_chart":
                    return [560, 340]; // Line chart
                case "monthly_savings_chart":
                    return [600, 360]; // Bar chart
                default:
                    return [600, 360]; // Default size
            }
        }
    };
    
    const imageModule = new ImageModule(imageOptions);

    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '<<', end: '>>' },
      modules: [imageModule],
      nullGetter() {
        return "";
      }
    });

    try {
        doc.render(clientData);
    } catch (error: any) {
        console.warn("Docxtemplater rendering error (likely missing tags):", error);
    }

    const buf = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    return buf;
  }
}
