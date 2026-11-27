
import { FortuneFile } from "../ToFortuneSheet/FortuneFile";
import { HandleZip } from "../ToFortuneSheet/HandleZip";
import { exportSheetExcel } from "../ToExcel/ExcelFile";
import { IFileType } from "./ICommon";
import * as ExcelJS from "exceljs";

const parseCsv = (source: string): string[][] => {
    const text = source.replace(/^\uFEFF/, "");
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;
    let closedQuote = false;

    for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        if (quoted) {
            if (char === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i += 1;
                } else {
                    quoted = false;
                    closedQuote = true;
                }
            } else if (char === "\r") {
                if (text[i + 1] === "\n") {
                    field += "\r\n";
                    i += 1;
                } else {
                    field += "\r";
                }
            } else {
                field += char;
            }
            continue;
        }

        if (char === ",") {
            row.push(field);
            field = "";
            closedQuote = false;
            continue;
        }
        if (char === "\r" || char === "\n") {
            if (char === "\r" && text[i + 1] === "\n") i += 1;
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
            closedQuote = false;
            continue;
        }
        if (closedQuote) {
            throw new Error("CSV has characters after a quoted field.");
        }
        if (char === '"') {
            if (field.length !== 0) throw new Error("CSV has a quote inside an unquoted field.");
            quoted = true;
        } else {
            field += char;
        }
    }

    if (quoted) throw new Error("CSV has an unclosed quoted field.");
    if (field.length || row.length || (!text.endsWith("\n") && !text.endsWith("\r"))) {
        row.push(field);
        rows.push(row);
    }
    return rows;
};

const convertCsvToExcel = async (file: File): Promise<ArrayBuffer> => {
    const rows = parseCsv(await file.text());

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");

    rows.forEach((row) => {
        worksheet.addRow(row);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as ArrayBuffer;
}

export const transformExcelToFortune = async (
    file: any,
    setSheets: any,
    setKey: any,
    sheetRef: any
) => {
    let excelFile: ArrayBuffer;
    let fileName: string = file.name;

    // check if the file is CSV
    if (file.type === 'text/csv' || file?.name?.toLowerCase()?.endsWith('.csv')) {
        // convert CSV to xlsx
        excelFile = await convertCsvToExcel(file);
        fileName = file.name.replace(/\.csv$/i, '.xlsx');
    } else {
        // process as excel file
        excelFile = await file.arrayBuffer();
    }

    const files = await new HandleZip(new File([excelFile], fileName)).unzipFile();
    const fortuneFile = new FortuneFile(files, fileName);
    fortuneFile.Parse();

    const lsh = fortuneFile.serialize();

    setSheets(lsh.sheets);
    setKey((k: number) => k + 1);

    setTimeout(() => {
        for (let sheet of lsh.sheets) {
            let config = sheet.config;
            sheetRef?.current?.setColumnWidth?.(config?.columnlen || {}, { id: sheet.id });
            sheetRef?.current?.setRowHeight?.(config?.rowlen || {}, { id: sheet.id });
        }
    }, 1);
};

export const transformFortuneToExcel = async (
    luckysheetRef: any,
    fileType: IFileType = IFileType.XLSX,
    download: boolean = true
) => {
    const result = await exportSheetExcel(luckysheetRef, fileType, download);
    return result;
};
