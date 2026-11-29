import { Buffer } from 'node:buffer';
import process from 'node:process';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    return res.status(500).json({ error: 'ImageKit API key is not configured on the server.' });
  }

  const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}`;

  try {
    const response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
      method: 'POST',
      headers: {
        'content-type': req.headers['content-type'],
        Authorization: authHeader,
      },
      body: req,
      duplex: 'half',
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (error) {
    console.error('ImageKit API server error:', error);
    return res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
}
