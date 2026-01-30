
export const config = {
  maxDuration: 60, // Allow up to 60s for generation
};

export default async function handler(req: any, res: any) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const apiKey = process.env.ARK_API_KEY;
    const baseUrl = process.env.ARK_BASE_URL;

    if (!apiKey || !baseUrl) {
      return res.status(500).json({ error: "Server config error: BytePlus API Key/URL missing" });
    }

    const { prompt, imageBase64, refImageBase64 } = req.body;
    
    if (!prompt || !imageBase64) {
      return res.status(400).json({ error: "Missing prompt or image" });
    }

    // 1. Prepare Endpoint (CV Images Generation - Synchronous)
    // NOTE: Seedream is a CV model, so we use /cv/images/generations, NOT /contents/generations
    const endpoint = `${baseUrl.replace(/\/$/, '')}/cv/images/generations`;
    
    // 2. Prepare Payload
    const imageList = [imageBase64];
    if (refImageBase64) {
        imageList.push(refImageBase64);
    }

    const payload = {
        model: "seedream-4-5-251128", // Model ID from user config
        prompt: prompt,
        image_urls: imageList, // Standard Ark V3 format for input images
        // Optional parameters if supported by model
        parameters: {
            // strength: 0.7 // Default strength often implied
        }
    };

    console.log(`[Seedream] Sending sync request to ${endpoint}...`);

    // 3. Submit Request
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errText = await response.text();
        console.error("[Seedream] API Error:", errText);
        throw new Error(`Seedream API Failed (${response.status}): ${errText}`);
    }

    const data = await response.json();
    
    // 4. Extract Result
    // V3 Sync response usually: { code: 0, data: { image_urls: [...] }, ... } OR { id:..., content: { ... } }
    // Let's handle generic structure
    const resultUrl = data.data?.image_urls?.[0] || data.data?.image_url || data.image_url;

    if (!resultUrl) {
         console.error("[Seedream] No URL in response:", JSON.stringify(data));
         throw new Error("No image URL returned from Seedream");
    }

    console.log("[Seedream] Success. Downloading result...");

    // 5. Download Image and Convert to Base64
    const imgRes = await fetch(resultUrl);
    const imgBuffer = await imgRes.arrayBuffer();
    const base64Output = Buffer.from(imgBuffer).toString('base64');
    
    return res.status(200).json({ 
      imageBase64: `data:image/png;base64,${base64Output}` 
    });

  } catch (error: any) {
    console.error("Seedream Handler Error:", error);
    return res.status(500).json({ 
      error: error.message || "Seedream Generation Failed" 
    });
  }
}
