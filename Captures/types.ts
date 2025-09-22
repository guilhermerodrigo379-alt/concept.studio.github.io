
export enum Mode {
  Create = 'create',
  Edit = 'edit',
}

export enum CreateFunction {
  Free = 'free',
  Seedream4k = 'seedream4k',
  Cinema = 'cinema',
  Scenario = 'scenario',
  Portrait = 'portrait',
  Video = 'video',
}

export enum EditFunction {
  AddRemove = 'add-remove',
  Retouch = 'retouch',
  Style = 'style',
  Compose = 'compose',
}

export interface ImageFile {
  base64: string;
  mimeType: string;
  name: string;
}

export interface GenerationHistoryItem {
  imageUrl: string;
  prompt: string;
  createFunction: CreateFunction;
  aspectRatio: string;
  negativePrompt?: string;
}
