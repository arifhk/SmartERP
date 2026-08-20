const express = require('express');
const multer = require('multer');
const cors = require('cors');
const PDFParser = require("pdf2json");
const path = require('path');

const app = express();
app.use(cors());
app.use(express.static(__dirname));

// ১. ফিক্সড: এখন ড্যাশবোর্ড অটোমেটিক লোড হবে
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const upload = multer({ storage: multer.memoryStorage() });

app.post('/api/upload-pdf', upload.single('challanFile'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'কোনো ফাইল সার্ভারে আসেনি!' });
    }

    const pdfParser = new PDFParser(this, 1);

    pdfParser.on("pdfParser_dataError", errData => {
        console.error("PDF Parsing Error:", errData.parserError);
        res.status(500).json({ success: false, message: 'পিডিএফ রিড করতে সমস্যা হয়েছে।' });
    });

    pdfParser.on("pdfParser_dataReady", pdfData => {
        try {
            const text = pdfParser.getRawTextContent();

            const challanNoMatch = text.match(/CHALLAN #\s*([A-Z0-9]+)/i);
            const dateMatch = text.match(/CHALLAN DATE:\s*([\d-]+[A-Za-z]+-\d{4}|\d{2}-\w{3}-\d{4})/i);
            const shopMatch = text.match(/TO \(Branch ID\):\s*(.+)/i);
            const warehouseMatch = text.match(/WareHouse ID:\s*(.+)/i);
            const addressMatch = text.match(/DELIVERY ADDRESS:\s*(.+)/i);
            
            let postedByStr = 'System';
            const linesArr = text.split('\n').map(l => l.trim()).filter(Boolean);
            const pbIndex = linesArr.findIndex(l => l.includes('(Posted By)'));
            
            if (pbIndex > 0) {
                const ignoreList = ['TOTAL', 'GRAND', 'PAGE', 'DATE', 'TIME', 'SYSTEM', 'PRINT', 'LTD', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'POINT', 'PLUS', 'STORE', 'DELIVERY', 'CHALLAN'];
                for(let i = pbIndex - 1; i >= Math.max(0, pbIndex - 3); i--) {
                    let line = linesArr[i];
                    let words = line.split(/\s+/);
                    if(words.length <= 2 && line.length < 20) {
                        let cleanWord = line.replace(/[^a-zA-Z]/g, '');
                        if(cleanWord.length > 2 && !ignoreList.includes(cleanWord.toUpperCase())) {
                            postedByStr = cleanWord;
                            break;
                        }
                    }
                }
            }

            let parsedData = {
                challanNo: challanNoMatch ? challanNoMatch[1].trim() : 'জানা যায়নি',
                challanDate: dateMatch ? dateMatch[1].trim() : 'জানা যায়নি',
                shopName: shopMatch ? shopMatch[1].replace(/\r/g, '').trim() : 'Central Store',
                warehouseId: warehouseMatch ? warehouseMatch[1].replace(/\r/g, '').trim() : 'Central Warehouse',
                deliveryAddress: addressMatch ? addressMatch[1].replace(/\r/g, '').trim() : 'Dhaka, Bangladesh',
                postedBy: postedByStr,
                products: []
            };

            const lines = text.split('\n');

            lines.forEach(line => {
                let cleanLine = line.replace(/\r/g, '').trim();
                
                // ২. ফিক্সড: সুপার ফ্লেক্সিবল রেজেক্স (হাইফেন বা সিরিয়াল ছাড়া লাইনও ধরবে)
                let rowMatch = cleanLine.match(/^(?:(\d+)\s+)?([A-Z0-9-]{5,15})\s+(.+)$/);
                
                if (rowMatch) {
                    let barcode = rowMatch[2];
                    let rest = rowMatch[3];

                    let trailingNumbers = rest.match(/(\d+)\s+(\d+)\s+([\d,]+)$/);
                    let mrp = 0, qty = 0, deliveryVal = 0;
                    let middleText = rest;

                    if (trailingNumbers) {
                        mrp = parseInt(trailingNumbers[1]) || 0;
                        qty = parseInt(trailingNumbers[2]) || 0;
                        deliveryVal = parseInt(trailingNumbers[3].replace(/,/g, '')) || (mrp * qty);
                        middleText = rest.substring(0, trailingNumbers.index).trim();
                    }

                    if (!trailingNumbers && !middleText.toUpperCase().includes('PLUS')) {
                        return; 
                    }

                    let itemCode = "";
                    let size = "Regular";
                    let productName = "";

                    let match = middleText.match(/PLUS POINT\s+([A-Z0-9-]+)\s*(.*?)(?=\s*PLUS POINT|$)/i);
                    
                    if (match) {
                        itemCode = match[1].trim();
                        let possibleSize = match[2].replace(/\.$/, '').trim();
                        
                        let sizeMatch = possibleSize.match(/\b(S|M|L|XL|XXL|Regular|Ragular)\b/i);
                        if(sizeMatch) {
                            size = sizeMatch[1].toUpperCase();
                            if(size === 'REGULAR' || size === 'RAGULAR') size = 'Regular';
                        }
                        
                        let namePart = middleText.substring(0, match.index).trim();
                        let parts = namePart.split(/\s+/);
                        while(parts.length > 0 && (/^\d+$/.test(parts[0]) || parts[0] === itemCode)) {
                            parts.shift();
                        }
                        productName = parts.join(' ').trim() || "MENS CASUAL SHIRT (F)";
                    } else {
                        itemCode = barcode;
                        productName = "Product";
                    }

                    if (barcode && qty > 0) {
                        parsedData.products.push({
                            barcode: barcode,
                            itemCode: itemCode,
                            size: size,
                            productName: productName,
                            mrp: mrp,
                            qty: qty,
                            deliveryVal: deliveryVal
                        });
                    }
                }
            });

            res.status(200).json({ success: true, data: parsedData });
        } catch (error) {
            console.error("Data Extraction Error:", error);
            res.status(500).json({ success: false, message: 'ডেটা পার্স করতে সমস্যা হয়েছে।' });
        }
    });

    pdfParser.parseBuffer(req.file.buffer);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 সার্ভার চালু হয়েছে: পোর্ট ${PORT}`);
});