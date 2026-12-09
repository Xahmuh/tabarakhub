import type { HRRequest } from '../../types';
import type { RegisteredCr } from './crEntities';
import { cleanBilingualString, resolveJobTitle, resolveNationality } from './hrLetterDocxGenerator';
import { createLetterHeadPdf, defaultMarkPositions, renderLetterHeadPages } from '../hr-letter-generator/letterHeadPdf';

const filePart = (value: string) => value.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 80);

const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bahrain'
});
const formatDate = (value?: string) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
};

const documentContent = (label: string, reason: string, salary: string) => {
    const key = label.toLowerCase();
    if (key.includes('experience')) {
        return { title: 'Experience Certificate', paragraph: 'This certificate confirms the work experience listed above and is issued at the employee’s request.' };
    }
    if (key.includes('employment')) {
        return { title: 'Employment Certificate', paragraph: 'This letter confirms the employee’s current employment and is issued at the employee’s request.' };
    }
    if (/\bnoc\b|no objection/.test(key)) {
        return {
            title: 'No Objection Certificate',
            paragraph: reason
                ? `The company has no objection to the following request: ${reason}.`
                : 'This certificate is issued for the stated administrative purpose at the employee’s request.'
        };
    }
    if (key.includes('bank')) {
        return {
            title: 'Bank Letter',
            paragraph: [
                salary && `The employee receives a monthly salary of ${salary} BHD.`,
                'This letter confirms the employment details above for banking purposes.'
            ].filter(Boolean).join(' ')
        };
    }
    if (key.includes('salary')) {
        return {
            title: key.includes('slip') ? label : 'Salary Certificate',
            paragraph: salary
                ? `The employee receives a monthly salary of ${salary} BHD, inclusive of applicable allowances.`
                : 'This certificate is issued at the employee’s request.'
        };
    }
    if (key.includes('embassy')) {
        return { title: 'Embassy Letter', paragraph: 'This letter confirms the employment details above for submission to the embassy.' };
    }
    return { title: label, paragraph: 'This letter is issued at the employee’s request for official purposes.' };
};

export async function createEnglishHrRequestPdfs(request: HRRequest, company: RegisteredCr) {
    const types = request.docTypes?.map(type => type.trim()).filter(Boolean);
    const names = types?.length ? types : ['Official Document'];
    const reason = cleanBilingualString(request.docReason, 'en').trim();
    const salaryValue = request.salary?.trim() ?? '';
    const salary = /^\d+(?:\.\d{1,3})?$/.test(salaryValue) ? Number(salaryValue).toFixed(3) : '';
    const name = (request.passportName || request.employeeName).trim().toUpperCase();
    const job = resolveJobTitle(request.jobTitle || 'Pharmacist', 'en');
    const identification = [
        request.nationality && `${resolveNationality(request.nationality, 'en')} national`,
        request.cpr && `CPR No. ${request.cpr}`,
        request.passport && `Passport No. ${request.passport}`,
        request.license && `NHRA License No. ${request.license}`
    ].filter(Boolean);
    const joinDate = formatDate(request.joinDate);
    const date = formatDate(request.timestamp);
    const ref = request.refNum || request.id;
    const signatureCaption = window.localStorage.getItem('tabarak_hr_letter_signatory_role_en')?.trim() || 'General Manager';
    const markLift = 54;
    const markPositions = {
        0: {
            signature: { ...defaultMarkPositions.signature, y: defaultMarkPositions.signature.y - markLift },
            stamp: { ...defaultMarkPositions.stamp, y: defaultMarkPositions.stamp.y - markLift }
        }
    };
    const files: { title: string; filename: string; blob: Blob }[] = [];
    const filenames = new Set<string>();

    for (const [index, type] of names.entries()) {
        const label = /^others?$/i.test(type) ? request.otherDocType?.trim() || 'Official Document' : type.replace(/^other:\s*/i, '');
        const isCustom = /^others?(?::|$)/i.test(type);
        const { title, paragraph } = isCustom
            ? { title: label || 'Official Document', paragraph: 'This letter is issued at the employee’s request for official purposes.' }
            : documentContent(label, reason, salary);
        const reference = [date && `Date: ${date}`, ref && `Ref: ${ref}`].filter(Boolean).join('    |    ');
        const text = [
            reference,
            '',
            title.toUpperCase(),
            '',
            'To Whom It May Concern,',
            '',
            `This is to certify that ${name}${identification.length ? ` (${identification.join('; ')})` : ''} is employed by ${company.cr_name} as ${job}${joinDate ? ` and joined on ${joinDate}` : ''}.`,
            '',
            paragraph,
            ...(reason ? ['', `Purpose: ${reason}`] : []),
            '',
            'Sincerely,',
            'Human Resources'
        ].join('\n');
        const rendered = await renderLetterHeadPages({
            company,
            header: 'company',
            showAddressFooter: true,
            showDate: false,
            text,
            signature: 'last',
            stamp: 'last',
            fitToOnePage: true,
            extraMarkClearance: markLift,
            paragraphStyles: { 0: { size: 10, bold: false, alignment: 'left' }, 2: { size: 16, bold: true, alignment: 'center' } }
        });
        if (rendered.pageImages.length !== 1) throw new Error(`${title} is too long for one A4 page. Shorten the request details and try again.`);
        const base = `${filePart(ref) || 'HR_Request'}_${filePart(title) || 'Document'}_EN`;
        const filename = filenames.has(base) ? `${base}_${index + 1}.pdf` : `${base}.pdf`;
        filenames.add(base);
        const blob = await createLetterHeadPdf(company.cr_name, rendered, markPositions, { title, signatureCaption, signatureScale: 0.8 });
        files.push({ title, filename, blob });
    }
    return files;
}
