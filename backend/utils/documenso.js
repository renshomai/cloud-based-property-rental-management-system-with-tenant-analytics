const https   = require('https');
const http    = require('http');
const { URL } = require('url');

const BASE_URL = process.env.DOCUMENSO_API_URL || 'https://app.documenso.com/api/v1';
const API_KEY  = process.env.DOCUMENSO_API_KEY;

/** Generic JSON request to the Documenso REST API */
function apiRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const url     = new URL(BASE_URL + path);
    const isHttps = url.protocol === 'https:';
    const mod     = isHttps ? https : http;

    const bodyData = body !== undefined ? Buffer.from(JSON.stringify(body)) : null;

    const req = mod.request({
      hostname: url.hostname,
      port:     url.port || (isHttps ? 443 : 80),
      path:     url.pathname + url.search,
      method,
      headers: {
        Authorization:  `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
        ...(bodyData ? { 'Content-Length': bodyData.length } : {}),
      },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        try {
          const json = JSON.parse(text);
          if (res.statusCode >= 400) {
            reject(new Error(json.message || `Documenso ${res.statusCode}: ${text.slice(0, 300)}`));
          } else {
            resolve(json);
          }
        } catch {
          reject(new Error(`Documenso non-JSON response (${res.statusCode}): ${text.slice(0, 200)}`));
        }
      });
    });

    req.on('error', reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
}

/** PUT raw bytes to a pre-signed S3 URL — no Documenso auth needed */
function putToPresignedUrl(presignedUrl, buffer, contentType) {
  return new Promise((resolve, reject) => {
    const u   = new URL(presignedUrl);
    const mod = u.protocol === 'https:' ? https : http;

    const req = mod.request({
      hostname: u.hostname,
      port:     u.port || (u.protocol === 'https:' ? 443 : 80),
      path:     u.pathname + u.search,
      method:   'PUT',
      headers: {
        'Content-Type':   contentType,
        'Content-Length': buffer.length,
      },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        if (res.statusCode >= 400) reject(new Error(`S3 upload failed: ${res.statusCode}`));
        else resolve();
      });
    });

    req.on('error', reject);
    req.write(buffer);
    req.end();
  });
}

/**
 * Signature field positions as % of page dimensions.
 * Our lease PDF is A4 single-page (or last page for multi-page).
 * Tenant signature is bottom-left; manager is bottom-right.
 */
const FIELD_POSITIONS = {
  tenant:  { pageX: 5,  pageY: 82, pageWidth: 35, pageHeight: 6 },
  manager: { pageX: 54, pageY: 82, pageWidth: 35, pageHeight: 6 },
};

/**
 * Create a Documenso document, upload the PDF, add signature fields, and return the documentId.
 *
 * signers: [{ email, name, role, signerKey }]
 *   signerKey: 'tenant' | 'manager' — determines signature field position
 */
async function createDocument({ title, pdfBuffer, signers }) {
  // Step 1: Create document + recipients → get pre-signed upload URL
  const created = await apiRequest('POST', '/documents', {
    title,
    recipients: signers.map(s => ({ email: s.email, name: s.name, role: s.role || 'SIGNER' })),
  });

  const { uploadUrl, documentId } = created;
  if (!uploadUrl || !documentId) {
    throw new Error('Documenso did not return uploadUrl or documentId');
  }

  // Step 2: Upload PDF to S3
  await putToPresignedUrl(uploadUrl, pdfBuffer, 'application/pdf');

  // Step 3: Add a SIGNATURE field for each signer at the correct position
  const fields = created.recipients.map((recipient, idx) => {
    const signer = signers[idx];
    const pos    = FIELD_POSITIONS[signer?.signerKey] || FIELD_POSITIONS.tenant;
    return {
      recipientId: recipient.recipientId,
      type:        'SIGNATURE',
      pageNumber:  1,
      pageX:       pos.pageX,
      pageY:       pos.pageY,
      pageWidth:   pos.pageWidth,
      pageHeight:  pos.pageHeight,
    };
  });

  await apiRequest('POST', `/documents/${documentId}/fields`, fields);

  return { documentId, recipients: created.recipients };
}

/**
 * Send a document for signing — triggers email to all recipients.
 */
async function sendDocument(documentId) {
  return apiRequest('POST', `/documents/${documentId}/send`, { sendEmail: true });
}

/**
 * Get document status and signing state.
 */
async function getDocument(documentId) {
  return apiRequest('GET', `/documents/${documentId}`);
}

/**
 * Download the completed signed PDF as a Buffer (follows redirects).
 */
function downloadSignedPdf(documentId) {
  function fetchUrl(targetUrl, redirectsLeft) {
    return new Promise((resolve, reject) => {
      if (redirectsLeft <= 0) return reject(new Error('Too many redirects downloading signed PDF'));
      const u   = new URL(targetUrl);
      const mod = u.protocol === 'https:' ? https : http;
      const isDocumensoUrl = targetUrl.startsWith(BASE_URL);

      const req = mod.request({
        hostname: u.hostname,
        port:     u.port || (u.protocol === 'https:' ? 443 : 80),
        path:     u.pathname + u.search,
        method:   'GET',
        headers:  isDocumensoUrl ? { Authorization: `Bearer ${API_KEY}` } : {},
      }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchUrl(res.headers.location, redirectsLeft - 1).then(resolve, reject);
        }
        if (res.statusCode >= 400) return reject(new Error(`Download failed: ${res.statusCode}`));
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      });
      req.on('error', reject);
      req.end();
    });
  }
  return fetchUrl(`${BASE_URL}/documents/${documentId}/download`, 5);
}

/**
 * Delete a document (e.g. when a lease is cancelled before signing).
 */
async function deleteDocument(documentId, reason = 'Deleted') {
  return apiRequest('DELETE', `/documents/${documentId}`, { reason });
}

module.exports = { createDocument, sendDocument, getDocument, downloadSignedPdf, deleteDocument };
