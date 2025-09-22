
import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";
import { ImageFile } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const enhancePromptWithGemini = async (prompt: string, referenceImage?: ImageFile): Promise<string> => {
  if (!prompt.trim()) {
    return prompt;
  }

  try {
    if (referenceImage) {
      const imagePart = {
        inlineData: {
          data: referenceImage.base64,
          mimeType: referenceImage.mimeType,
        },
      };
      const textPart = {
        text: `Prompt do usuário: "${prompt}"`,
      };
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [imagePart, textPart] },
        config: {
          systemInstruction: `Você é um especialista em análise de arte e engenharia de prompts. Sua missão é criar um prompt de geração de imagem detalhado e evocativo a partir de um texto do usuário (o "assunto") e uma imagem de referência (o "estilo").

1.  **Análise de Estilo:** Extraia meticulosamente as características visuais da imagem de referência. Identifique e descreva: o estilo artístico (ex: fotorrealismo, pintura a óleo, arte vetorial), a paleta de cores predominante, o tipo de iluminação (ex: suave, dramática, luz do dia), a composição, as texturas visíveis e a atmosfera geral.
2.  **Construção do Prompt:** Combine o "assunto" do usuário com a sua "análise de estilo". O novo prompt deve descrever claramente o assunto desejado, mas renderizado com todas as características estilísticas que você extraiu da imagem de referência.

O resultado final deve ser um único parágrafo de texto: o prompt aprimorado, pronto para ser usado. Não inclua nenhuma outra informação, explicação, ou formatação como aspas ou marcadores. Apenas o texto do prompt.`,
          temperature: 0.7,
        },
      });
      return response.text.trim();
    } else {
      // Fallback to text-only enhancement
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Prompt do usuário: "${prompt}"`,
        config: {
          systemInstruction: `Você é um assistente criativo que expande prompts de usuário simples em prompts detalhados, descritivos e vívidos para um modelo de geração de imagem de IA (como Midjourney ou DALL-E).
- Foque nos detalhes visuais: Descreva o assunto, o fundo, cores, texturas e atmosfera.
- Sugira um estilo: ex., fotorrealista, pintura a óleo, arte vetorial, renderização 3D, iluminação cinematográfica.
- Adicione detalhes de câmera: ex., foto em grande angular, macro, vista aérea.
- Sua resposta deve ser APENAS o texto do prompt aprimorado, sem frases introdutórias, explicações ou aspas. Apenas o prompt puro, pronto para ser usado.`,
          temperature: 0.8,
        },
      });
      return response.text.trim();
    }
  } catch (error) {
    console.error("Error enhancing prompt:", error);
    throw new Error('Falha ao melhorar o prompt com IA.');
  }
};

const getMimeType = (fileName: string): string => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  switch (extension) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
};

const getStylePrompt = (prompt: string, createFunction: string): string => {
  switch(createFunction) {
    case 'seedream4k':
      return `Cinematic film still of ${prompt}. Shot on 70mm film, capturing hyper-detailed textures and lifelike features. Professional color grading, dramatic, award-winning photography, 4K UHD, ultra-realistic, sharp focus, volumetric lighting, epic composition.`;
    case 'cinema':
      return `Cinematic film still of ${prompt}, dramatic cinematic lighting, shallow depth of field, 35mm film grain, anamorphic lens flare, professionally color graded, ultra realistic.`;
    case 'scenario':
      return `Breathtaking fantasy landscape concept art of ${prompt}. A beautiful scenic digital painting, epic scale, highly detailed environment, atmospheric lighting.`;
    case 'portrait':
      return `Professional studio portrait photograph of ${prompt}, hyper-realistic, sharp focus, detailed skin texture, expressive, neutral background, dramatic lighting.`;
    default: // free
      return `A highly detailed, photorealistic image of: ${prompt}.`;
  }
};

const getModifiedPrompt = (prompt: string, createFunction: string, negativePrompt?: string): string => {
  const basePrompt = getStylePrompt(prompt, createFunction);
  if (negativePrompt && negativePrompt.trim()) {
    // This syntax is effective for Imagen models.
    return `${basePrompt} --no ${negativePrompt.trim()}`;
  }
  return basePrompt;
};

export const generateImageWithGemini = async (
  prompt: string, 
  createFunction: string,
  aspectRatio: string,
  baseImages?: ImageFile[],
  negativePrompt?: string
): Promise<string> => {

  if (baseImages && baseImages.length > 0) {
    const imageParts = baseImages.map(img => ({
      inlineData: {
        data: img.base64,
        mimeType: img.mimeType,
      },
    }));
    
    const styledPrompt = getStylePrompt(prompt, createFunction);
    
    const newPrompt = `**Instrução Crítica:** Sua tarefa é criar uma imagem nova, fundindo o estilo da imagem de referência com as diretrizes do prompt de texto.

1.  **Análise de Estilo Primário (Imagem de Referência):** Extraia as características visuais essenciais da imagem de referência: paleta de cores, iluminação, composição, textura e atmosfera geral. Esta é a sua principal inspiração de estilo.
2.  **Análise de Estilo Secundário (Prompt de Texto):** O prompt de texto a seguir contém o **assunto** principal, mas também pode incluir palavras-chave de estilo importantes (como "cinematográfico", "4K", "retrato de estúdio").
3.  **Criação da Imagem:** Gere uma imagem completamente nova que represente o **assunto** do prompt de texto. O estilo final deve ser uma fusão, priorizando a estética da imagem de referência, mas incorporando fielmente os elementos de estilo e a intenção (ex: "dramático", "hiper-detalhado") descritos no prompt de texto.

**NÃO EDITE** a imagem de referência. Crie uma obra original.

**Prompt de Texto (Assunto e Estilo Secundário):** "${styledPrompt}"
${negativePrompt && negativePrompt.trim() ? `\n**Restrições (Prompt Negativo):** A imagem gerada NÃO DEVE conter os seguintes elementos: ${negativePrompt.trim()}` : ''}`;
    
    const textPart = { text: newPrompt };
    
    const parts: any[] = [...imageParts, textPart];
    
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: { parts: parts },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    const firstCandidate = response.candidates?.[0];
    if (!firstCandidate?.content?.parts) {
      throw new Error('Invalid response from the AI model for image generation.');
    }

    const imagePart = firstCandidate.content.parts.find(p => p.inlineData);
    if (imagePart?.inlineData) {
      const { data, mimeType } = imagePart.inlineData;
      return `data:${mimeType};base64,${data}`;
    }

    const textPartFound = firstCandidate.content.parts.find(p => p.text);
    if (textPartFound?.text) {
      throw new Error(`Image generation failed. The AI responded: ${textPartFound.text}`);
    }

    throw new Error('Image generation with a reference image failed, no image part was returned in the response.');
  } else {
    const modifiedPrompt = getModifiedPrompt(prompt, createFunction, negativePrompt);
    const response = await ai.models.generateImages({
      model: 'imagen-4.0-generate-001',
      prompt: modifiedPrompt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg',
        aspectRatio: aspectRatio as "1:1" | "16:9" | "9:16" | "4:3" | "3:4",
      },
    });

    if (response.generatedImages && response.generatedImages.length > 0) {
      const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
      return `data:image/jpeg;base64,${base64ImageBytes}`;
    } else {
      throw new Error('Image generation failed, no images returned.');
    }
  }
};

export const generateVideoWithGemini = async (
  prompt: string,
  duration: number,
  fps: number,
  onProgress: (progress: number, message: string) => void,
  referenceImage?: ImageFile
): Promise<string> => {
  onProgress(1, "Enviando solicitação de vídeo...");

  const imagePayload = referenceImage ? {
    imageBytes: referenceImage.base64,
    mimeType: referenceImage.mimeType,
  } : undefined;

  let operation = await ai.models.generateVideos({
    model: 'veo-2.0-generate-001',
    prompt: prompt,
    image: imagePayload,
    config: {
      numberOfVideos: 1,
      durationSeconds: duration,
      fps: fps,
    },
  });

  onProgress(5, "Operação de vídeo iniciada. Aguardando progresso...");
  let lastProgress = 5;

  while (!operation.done) {
    // Poll every 5 seconds for smoother progress updates.
    await new Promise((resolve) => setTimeout(resolve, 5000));
    operation = await ai.operations.getVideosOperation({ operation: operation });

    // The VEO API returns progress in the metadata
    const progressPercent = (operation.metadata as any)?.progressPercent;
    
    if (typeof progressPercent === 'number' && progressPercent > lastProgress) {
        lastProgress = progressPercent;
        onProgress(progressPercent, "Renderizando seu vídeo...");
    }
  }

  if (operation.error) {
    throw new Error(`A geração de vídeo falhou: ${operation.error.message}`);
  }

  onProgress(95, "Quase pronto! Finalizando o vídeo...");

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;

  if (!downloadLink) {
    throw new Error('A geração de vídeo falhou, nenhum link de download foi retornado.');
  }

  return downloadLink;
};

export const generateVariationsWithGemini = async (
  prompt: string,
  createFunction: string,
  aspectRatio: string,
  negativePrompt?: string
): Promise<string[]> => {
  const modifiedPrompt = getModifiedPrompt(prompt, createFunction, negativePrompt);

  const response = await ai.models.generateImages({
    model: 'imagen-4.0-generate-001',
    prompt: modifiedPrompt,
    config: {
      numberOfImages: 4,
      outputMimeType: 'image/jpeg',
      aspectRatio: aspectRatio as "1:1" | "16:9" | "9:16" | "4:3" | "3:4",
    },
  });

  if (response.generatedImages && response.generatedImages.length > 0) {
    return response.generatedImages.map(img => `data:image/jpeg;base64,${img.image.imageBytes}`);
  } else {
    throw new Error('Variation generation failed, no images returned.');
  }
};

export const editImageWithGemini = async (
  prompt: string, 
  editFunction: string,
  image1: ImageFile, 
  image2?: ImageFile
): Promise<string> => {
  
  const imagePart1 = {
    inlineData: {
      data: image1.base64,
      mimeType: image1.mimeType,
    },
  };
  
  const parts: any[] = [imagePart1];

  if (editFunction === 'compose' && image2) {
    const imagePart2 = {
      inlineData: {
        data: image2.base64,
        mimeType: image2.mimeType,
      },
    };
    parts.push(imagePart2);
  }
  
  let finalPrompt: string;
  switch (editFunction) {
      case 'compose':
          finalPrompt = `Sua tarefa é unir as duas imagens fornecidas de forma criativa e coesa, seguindo a instrução do usuário. A primeira imagem é a base. Analise os elementos de ambas as imagens (assuntos, fundos, estilos) e combine-os em uma única imagem. Instrução: "${prompt}"`;
          break;
      case 'style':
          finalPrompt = `Aplique um novo estilo artístico à imagem fornecida com base na seguinte descrição. O conteúdo principal e a composição da imagem devem ser preservados, mas a estética (cores, texturas, iluminação, etc.) deve ser completamente transformada para corresponder ao prompt. Novo estilo: "${prompt}"`;
          break;
      case 'add-remove':
          finalPrompt = `Modifique a imagem fornecida seguindo esta instrução precisa. Adicione ou remova objetos, pessoas ou elementos conforme descrito. Tente manter o resto da imagem o mais consistente possível com o original. Instrução: "${prompt}"`;
          break;
      case 'retouch':
          finalPrompt = `Realize um retoque sutil na imagem com base na seguinte instrução. Melhore a qualidade, corrija pequenas imperfeições ou ajuste a aparência geral sem alterar drasticamente o conteúdo. Instrução: "${prompt}"`;
          break;
      default:
          finalPrompt = prompt;
  }
  
  parts.push({ text: finalPrompt });

  const contents: any = { parts };
  
  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image-preview',
    contents: contents,
    config: {
      responseModalities: [Modality.IMAGE, Modality.TEXT],
    },
  });

  const firstCandidate = response.candidates?.[0];
  if (!firstCandidate?.content?.parts) {
    throw new Error('Invalid response from the AI model for image editing.');
  }

  const imagePart = firstCandidate.content.parts.find(p => p.inlineData);
  if (imagePart?.inlineData) {
    const { data, mimeType } = imagePart.inlineData;
    return `data:${mimeType};base64,${data}`;
  }

  const textPart = firstCandidate.content.parts.find(p => p.text);
  if (textPart?.text) {
    throw new Error(`Image editing failed. The AI responded: ${textPart.text}`);
  }

  throw new Error('Image editing failed, no image part was returned in the response.');
};

export const upscaleImageWithGemini = async (
  image: ImageFile,
  upscaleValue: number | '4K'
): Promise<string> => {
  const imagePart = {
    inlineData: {
      data: image.base64,
      mimeType: image.mimeType,
    },
  };

  let promptText: string;
  if (upscaleValue === '4K') {
      promptText = `Upscale this image to 4K resolution (approximately 3840 pixels on the longest side), significantly enhancing its resolution, sharpness, and fine details without changing the core content or style. Make it ultra high-definition.`;
  } else {
      promptText = `Upscale this image by ${upscaleValue}x, significantly enhancing its resolution, sharpness, and fine details without changing the core content or style. Make it high-definition.`;
  }

  const promptPart = { text: promptText };

  const contents: any = { parts: [imagePart, promptPart] };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image-preview',
    contents: contents,
    config: {
      responseModalities: [Modality.IMAGE, Modality.TEXT],
    },
  });

  const firstCandidate = response.candidates?.[0];
  if (!firstCandidate?.content?.parts) {
    throw new Error('Invalid response from the AI model for image upscaling.');
  }

  // FIX: Renamed variable to avoid redeclaration of 'imagePart'.
  const foundImagePart = firstCandidate.content.parts.find(p => p.inlineData);
  if (foundImagePart?.inlineData) {
    const { data, mimeType } = foundImagePart.inlineData;
    return `data:${mimeType};base64,${data}`;
  }

  const textPart = firstCandidate.content.parts.find(p => p.text);
  if (textPart?.text) {
    throw new Error(`Image upscaling failed. The AI responded: ${textPart.text}`);
  }
  
  throw new Error('Image upscaling failed, no image part was returned in the response.');
};
