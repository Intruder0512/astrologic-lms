const crypto = require('crypto');
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

// Cloudflare R2 (S3-compatible). The bucket stays PRIVATE: browsers only ever get
// short-lived signed URLs, issued after an enrollment check.
const cfg = () => ({
  accountId: process.env.R2_ACCOUNT_ID,
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  bucket: process.env.R2_BUCKET,
});

const isConfigured = () => {
  const c = cfg();
  return !!(c.accountId && c.accessKeyId && c.secretAccessKey && c.bucket);
};

let client;
const getClient = () => {
  if (!isConfigured()) {
    const err = new Error('Video storage is not set up yet. Add the R2 settings in the hosting environment variables.');
    err.statusCode = 503;
    throw err;
  }
  if (!client) {
    const c = cfg();
    client = new S3Client({
      region: 'auto',
      forcePathStyle: true,
      endpoint: `https://${c.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
      // R2 does not accept the optional checksum headers newer SDKs add by default
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return client;
};

const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB per lesson video

const newVideoKey = (courseId, lessonId, ext) => `videos/${courseId}/${lessonId}/${crypto.randomBytes(8).toString('hex')}.${ext}`;

// Only keys this app generated are ever signed or deleted
const isVideoKey = (key) => /^videos\/[0-9a-f]{24}\/[0-9a-f]{24}\/[0-9a-f]{16}\.(mp4|webm|mov)$/.test(String(key || ''));

const signUpload = (key, contentType, expiresIn = 3600) =>
  getSignedUrl(getClient(), new PutObjectCommand({ Bucket: cfg().bucket, Key: key, ContentType: contentType }), { expiresIn });

const signDownload = (key, expiresIn = 4 * 3600) =>
  getSignedUrl(getClient(), new GetObjectCommand({ Bucket: cfg().bucket, Key: key }), { expiresIn });

const objectInfo = async (key) => {
  try {
    const r = await getClient().send(new HeadObjectCommand({ Bucket: cfg().bucket, Key: key }));
    return { size: r.ContentLength, type: r.ContentType };
  } catch (e) {
    if (e.$metadata?.httpStatusCode === 404 || e.name === 'NotFound') return null;
    throw e;
  }
};

// Best effort: a failed delete must never block removing a lesson
const removeObject = async (key) => {
  if (!isVideoKey(key) || !isConfigured()) return;
  try {
    await getClient().send(new DeleteObjectCommand({ Bucket: cfg().bucket, Key: key }));
  } catch (e) {
    console.error('R2 delete failed for', key, e.message);
  }
};

module.exports = { isConfigured, VIDEO_TYPES, MAX_VIDEO_BYTES, newVideoKey, isVideoKey, signUpload, signDownload, objectInfo, removeObject };
