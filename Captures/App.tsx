
import React, { useState, useCallback, useMemo, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { Mode, CreateFunction, EditFunction, ImageFile, GenerationHistoryItem } from './types';
import { generateImageWithGemini, editImageWithGemini, upscaleImageWithGemini, generateVariationsWithGemini, enhancePromptWithGemini, generateVideoWithGemini } from './services/geminiService';
import { FunctionCard } from './components/FunctionCard';
import { UploadArea } from './components/UploadArea';
import { Icon } from './components/Icon';
import { EffectSlider } from './components/EffectSlider';
import { HistoryPanel } from './components/HistoryPanel';
import { ProgressBar } from './components/ProgressBar';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';

// --- START of Helper Components ---
const CollapsibleSection: React.FC<{ title: string; children: React.ReactNode; defaultOpen?: boolean }> = ({ title, children, defaultOpen = false }) => (
    <details className="group border-b border-gray-700/50" open={defaultOpen}>
        <summary className="flex justify-between items-center py-3 cursor-pointer text-sm font-semibold text-gray-200 hover:text-white transition-colors list-none">
            {title}
            <Icon name="chevron-down" className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform"/>
        </summary>
        <div className="pb-4 space-y-4">
            {children}
        </div>
    </details>
);

const useToasts = () => {
    const [toasts, setToasts] = useState<{id: number, message: string, type: string}[]>([]);
    const addToast = (message: string, type = 'error') => {
        const id = Date.now();
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 5000);
    };
    return { toasts, addToast };
};

const Toast: React.FC<{ message: string; type: string; onDismiss: () => void }> = ({ message, type, onDismiss }) => {
    const bgColor = type === 'error' ? 'bg-red-500/90' : 'bg-lime-500/90';
    return (
        <div className={`flex items-center justify-between w-full max-w-sm p-4 text-white ${bgColor} rounded-lg shadow-lg backdrop-blur-sm animate-pulse`}>
            <span>{message}</span>
            <button onClick={onDismiss} className="p-1 -mr-2 rounded-full hover:bg-white/20">
              <Icon name="close" className="w-5 h-5" />
            </button>
        </div>
    );
};

const ExportModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onExport: (format: 'jpeg' | 'png', quality: number) => void;
  format: 'jpeg' | 'png';
  setFormat: (format: 'jpeg' | 'png') => void;
  quality: number;
  setQuality: (quality: number) => void;
}> = ({ isOpen, onClose, onExport, format, setFormat, quality, setQuality }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
            <div className="bg-gray-900 rounded-lg shadow-2xl p-6 w-full max-w-md border border-gray-800" onClick={e => e.stopPropagation()}>
                <h2 className="text-xl font-bold text-white mb-4">Exportar Imagem</h2>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Formato</label>
                        <div className="flex space-x-2">
                            <button onClick={() => setFormat('jpeg')} className={`flex-1 p-2 rounded-md text-sm transition-colors ${format === 'jpeg' ? 'bg-lime-500 text-slate-900 font-semibold' : 'bg-gray-800 hover:bg-gray-700'}`}>JPEG</button>
                            <button onClick={() => setFormat('png')} className={`flex-1 p-2 rounded-md text-sm transition-colors ${format === 'png' ? 'bg-lime-500 text-slate-900 font-semibold' : 'bg-gray-800 hover:bg-gray-700'}`}>PNG</button>
                        </div>
                    </div>
                    {format === 'jpeg' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Qualidade: {quality}%</label>
                            <input type="range" min="10" max="100" value={quality} onChange={e => setQuality(Number(e.target.value))} />
                        </div>
                    )}
                </div>
                <div className="mt-6 flex justify-end space-x-3">
                    <button onClick={onClose} className="px-4 py-2 rounded-md text-sm font-semibold bg-gray-800 hover:bg-gray-700 text-gray-100 transition-colors">Cancelar</button>
                    <button onClick={() => onExport(format, quality)} className="px-4 py-2 rounded-md text-sm font-semibold bg-lime-500 hover:bg-lime-600 text-slate-900 transition-colors">Exportar</button>
                </div>
            </div>
        </div>
    );
};
// --- END of Helper Components ---

const createFunctions = [
  { id: CreateFunction.Free, name: "Prompt", icon: "sparkles" },
  { id: CreateFunction.Video, name: "Vídeo", icon: "video" },
  { id: CreateFunction.Seedream4k, name: "4K Style", icon: "4k" },
  { id: CreateFunction.Cinema, name: "Cinema", icon: "cinema" },
  { id: CreateFunction.Scenario, name: "Cenário", icon: "scenario" },
  { id: CreateFunction.Portrait, name: "Retrato", icon: "portrait" },
];

const editFunctions = [
  { id: EditFunction.AddRemove, name: "Adicionar/Remover", icon: "add" },
  { id: EditFunction.Retouch, name: "Retoque", icon: "retouch" },
  { id: EditFunction.Style, name: "Estilo", icon: "style" },
  { id: EditFunction.Compose, name: "Unir", icon: "compose" },
];

const aspectRatios = [
    { id: '1:1', name: '1:1' },
    { id: '16:9', name: '16:9' },
    { id: '9:16', name: '9:16' },
    { id: '4:3', name: '4:3' },
    { id: '3:4', name: '3:4' },
];

const fileToImageFile = (file: File): Promise<ImageFile> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target && typeof event.target.result === 'string') {
                const base64WithPrefix = event.target.result;
                const base64 = base64WithPrefix.split(',')[1];
                resolve({
                    base64,
                    mimeType: file.type,
                    name: file.name
                });
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};

const dataUrlToImageFile = async (dataUrl: string, name: string): Promise<ImageFile> => {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], name, { type: blob.type });
    return fileToImageFile(file);
}

const initialEffects = {
    blur: 0,
    brightness: 100,
    contrast: 100,
    sepia: 0,
};

type Effects = typeof initialEffects;
type HistoryState = { image: string | null; effects: Effects };

const applyEffectsToImage = (
    imageUrl: string,
    filterCss: string,
    format: 'image/jpeg' | 'image/png' = 'image/jpeg',
    quality: number = 92
): Promise<string> => {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = imageUrl;

        image.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                reject(new Error("Could not get canvas context."));
                return;
            }
            
            canvas.width = image.width;
            canvas.height = image.height;
            
            ctx.filter = filterCss;
            ctx.drawImage(image, 0, 0);

            const qualityForDataUrl = (format === 'image/jpeg') ? quality / 100 : undefined;
            resolve(canvas.toDataURL(format, qualityForDataUrl));
        };

        image.onerror = (err) => {
            console.error("Error loading image for applying effects:", err);
            reject(new Error("Failed to load image to apply effects."));
        };
    });
};


export default function App() {
    const [prompt, setPrompt] = useState<string>('');
    const [negativePrompt, setNegativePrompt] = useState<string>('');
    const [mode, setMode] = useState<Mode>(Mode.Create);
    const [activeCreateFunc, setActiveCreateFunc] = useState<CreateFunction>(CreateFunction.Free);
    const [activeEditFunc, setActiveEditFunc] = useState<EditFunction>(EditFunction.AddRemove);
    const [aspectRatio, setAspectRatio] = useState<string>('1:1');
    const [videoDuration, setVideoDuration] = useState<number>(5);
    const [videoFps, setVideoFps] = useState<number>(24);
    
    // State for create mode with multiple reference images
    const [referenceImages, setReferenceImages] = useState<ImageFile[]>([]);
    const [referenceImagePreviews, setReferenceImagePreviews] = useState<string[]>([]);
    
    // State for video reference image
    const [videoReferenceImage, setVideoReferenceImage] = useState<ImageFile | null>(null);
    const [videoReferencePreview, setVideoReferencePreview] = useState<string | null>(null);

    // State for edit mode
    const [image1, setImage1] = useState<ImageFile | null>(null);
    const [image2, setImage2] = useState<ImageFile | null>(null);
    const [image1Preview, setImage1Preview] = useState<string | null>(null);
    const [image2Preview, setImage2Preview] = useState<string | null>(null);
    
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [videoBlobUrl, setVideoBlobUrl] = useState<string | null>(null);
    const [beforeImage, setBeforeImage] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isUpscaling, setIsUpscaling] = useState<boolean>(false);
    
    const { toasts, addToast } = useToasts();
    const setToastError = (message: string) => addToast(message, 'error');

    const [effects, setEffects] = useState(initialEffects);
    const [generationHistory, setGenerationHistory] = useState<GenerationHistoryItem[]>([]);
    
    const [upscaleValue, setUpscaleValue] = useState<number | '4K'>(2);

    const [editHistory, setEditHistory] = useState<HistoryState[]>([{ image: null, effects: initialEffects }]);
    const [currentHistoryIndex, setCurrentHistoryIndex] = useState(0);

    const [progress, setProgress] = useState<number | null>(null);
    const [progressMessage, setProgressMessage] = useState<string>('');
    const [isUploading, setIsUploading] = useState<{ [key: string]: boolean }>({});
    const progressIntervalRef = useRef<any>(null);

    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [exportFormat, setExportFormat] = useState<'jpeg' | 'png'>('jpeg');
    const [exportQuality, setExportQuality] = useState(92);

    const [variations, setVariations] = useState<string[]>([]);
    const [isGeneratingVariations, setIsGeneratingVariations] = useState<boolean>(false);
    const [lastGenerationData, setLastGenerationData] = useState<{prompt: string, func: CreateFunction, ratio: string, negativePrompt?: string} | null>(null);
    const [isEnhancingPrompt, setIsEnhancingPrompt] = useState<boolean>(false);
    
    // Drag-and-drop state for reference images
    const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
    const [dragOverItemIndex, setDragOverItemIndex] = useState<number | null>(null);
    
    // Zoom and Pan state for the main image viewer
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const panState = useRef({ isPanning: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0 });
    const imageContainerRef = useRef<HTMLDivElement>(null);

    const isComposeMode = useMemo(() => mode === Mode.Edit && activeEditFunc === EditFunction.Compose, [mode, activeEditFunc]);

    useEffect(() => {
        // Reset zoom and pan whenever a new image is generated or loaded
        if (generatedImage) {
            setZoom(1);
            setPan({ x: 0, y: 0 });
        }
    }, [generatedImage]);

    const startLoadingProgress = (messages: string[]) => {
        setProgress(0);
        let currentProgress = 0;
        let messageIndex = 0;
        setProgressMessage(messages[messageIndex]);

        const messageInterval = setInterval(() => {
            messageIndex = (messageIndex + 1) % messages.length;
            setProgressMessage(messages[messageIndex]);
        }, 4000);

        progressIntervalRef.current = setInterval(() => {
            currentProgress += Math.random() * 2;
            if (currentProgress >= 99) {
                clearInterval(progressIntervalRef.current);
            } else {
                setProgress(currentProgress);
            }
        }, 100);
        return () => {
            clearInterval(progressIntervalRef.current);
            clearInterval(messageInterval);
        }
    };

    const finishLoadingProgress = () => {
        if(progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current);
        }
        setProgress(100);
        setProgressMessage("Finalizando...");
        setTimeout(() => {
            setProgress(null);
            setIsLoading(false);
            setIsUpscaling(false);
            setIsGeneratingVariations(false);
        }, 500);
    };

    const addStateToHistory = useCallback((state: HistoryState) => {
        const newHistory = editHistory.slice(0, currentHistoryIndex + 1);
        const lastState = newHistory[newHistory.length - 1];
        if (lastState && lastState.image === state.image && JSON.stringify(lastState.effects) === JSON.stringify(state.effects)) return;
        newHistory.push(state);
        setEditHistory(newHistory);
        setCurrentHistoryIndex(newHistory.length - 1);
    }, [editHistory, currentHistoryIndex]);

    const setNewImageResult = useCallback((newImage: string, beforeImageSource: string | null) => {
        setGeneratedImage(newImage);
        setVideoBlobUrl(null); // Clear video result
        setBeforeImage(beforeImageSource);
        setEffects(initialEffects);
        addStateToHistory({ image: newImage, effects: initialEffects });
    }, [addStateToHistory]);
    
    const handleSelectFile = async (file: File, setImage: React.Dispatch<React.SetStateAction<ImageFile | null>>, setPreview: React.Dispatch<React.SetStateAction<string | null>>, uploaderId: string) => {
        setIsUploading(prev => ({ ...prev, [uploaderId]: true }));
        try {
            const imageFile = await fileToImageFile(file);
            setImage(imageFile);
            setPreview(URL.createObjectURL(file));
        } catch (error) {
            console.error("File processing error:", error);
            setToastError("Falha ao processar o arquivo.");
        } finally {
            setIsUploading(prev => ({ ...prev, [uploaderId]: false }));
        }
    };
    
    const handleAddReferenceImage = async (file: File) => {
        if (referenceImages.length >= 5) {
            setToastError("Você pode enviar no máximo 5 imagens de referência.");
            return;
        }
        setIsUploading(prev => ({ ...prev, 'ref-image': true }));
        try {
            const imageFile = await fileToImageFile(file);
            setReferenceImages(prev => [...prev, imageFile]);
            setReferenceImagePreviews(prev => [...prev, URL.createObjectURL(file)]);
        } catch (error) {
            console.error("File processing error:", error);
            setToastError("Falha ao processar o arquivo.");
        } finally {
            setIsUploading(prev => ({ ...prev, 'ref-image': false }));
        }
    };

    const handleRemoveReferenceImage = (indexToRemove: number) => {
        const previewToRemove = referenceImagePreviews[indexToRemove];
        if (previewToRemove) {
            URL.revokeObjectURL(previewToRemove);
        }
        setReferenceImages(prev => prev.filter((_, index) => index !== indexToRemove));
        setReferenceImagePreviews(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const handleRemoveVideoReferenceImage = () => {
        if (videoReferencePreview) {
            URL.revokeObjectURL(videoReferencePreview);
        }
        setVideoReferenceImage(null);
        setVideoReferencePreview(null);
    };

    const handleDragStart = (e: React.DragEvent, index: number) => {
        setDraggedItemIndex(index);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragEnter = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        if (index !== draggedItemIndex) {
            setDragOverItemIndex(index);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        // This is necessary to allow dropping
        e.preventDefault();
    };
    
    const handleDragLeave = (e: React.DragEvent) => {
        setDragOverItemIndex(null);
    };

    const handleDrop = (e: React.DragEvent, dropIndex: number) => {
        if (draggedItemIndex === null || draggedItemIndex === dropIndex) {
            setDraggedItemIndex(null);
            setDragOverItemIndex(null);
            return;
        }

        const newReferenceImages = [...referenceImages];
        const draggedImage = newReferenceImages.splice(draggedItemIndex, 1)[0];
        newReferenceImages.splice(dropIndex, 0, draggedImage);

        const newReferenceImagePreviews = [...referenceImagePreviews];
        const draggedPreview = newReferenceImagePreviews.splice(draggedItemIndex, 1)[0];
        newReferenceImagePreviews.splice(dropIndex, 0, draggedPreview);

        setReferenceImages(newReferenceImages);
        setReferenceImagePreviews(newReferenceImagePreviews);
        
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const handleDragEnd = () => {
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };


    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setToastError('Por favor, insira um prompt.');
            return;
        }
        setIsLoading(true);
        setBeforeImage(null);
        setGeneratedImage(null);
        setVideoBlobUrl(null);
        setVariations([]);
        const stopProgress = startLoadingProgress(["Invocando a criatividade...", "Pintando pixels...", "Consultando as musas da IA..."]);

        try {
            const result = await generateImageWithGemini(prompt, activeCreateFunc, aspectRatio, referenceImages, negativePrompt);
            setNewImageResult(result, null);
            const historyItem = { imageUrl: result, prompt, createFunction: activeCreateFunc, aspectRatio, negativePrompt };
            setGenerationHistory(prev => [historyItem, ...prev].slice(0, 8)); // Keep last 8
            setLastGenerationData({prompt, func: activeCreateFunc, ratio: aspectRatio, negativePrompt});
        } catch (error) {
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Ocorreu um erro desconhecido.');
        } finally {
            stopProgress();
            finishLoadingProgress();
        }
    };

    const handleGenerateVideo = async () => {
        if (!prompt.trim()) {
            setToastError('Por favor, insira um prompt para o vídeo.');
            return;
        }
        setIsLoading(true);
        setBeforeImage(null);
        setGeneratedImage(null);
        setVideoBlobUrl(null);
        setVariations([]);
        setProgress(0);
        setProgressMessage("Iniciando...");

        try {
            const onProgressUpdate = (progress: number, message: string) => {
                setProgress(progress);
                setProgressMessage(message);
            };

            const downloadLink = await generateVideoWithGemini(prompt, videoDuration, videoFps, onProgressUpdate, videoReferenceImage ?? undefined);

            if (!process.env.API_KEY) {
                throw new Error("A chave de API não está configurada para baixar o vídeo.");
            }

            setProgressMessage("Baixando o vídeo...");
            const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Falha ao baixar o vídeo: ${response.status} ${response.statusText}. Detalhes: ${errorText}`);
            }
            const videoBlob = await response.blob();
            const blobUrl = URL.createObjectURL(videoBlob);
            setVideoBlobUrl(blobUrl);

            // Success path
            setProgress(100);
            setProgressMessage("Concluído!");
            setTimeout(() => {
                setProgress(null);
                setIsLoading(false);
            }, 1000); // Show "Concluído!" for a second

        } catch (error) {
            // Error path
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Ocorreu um erro ao gerar o vídeo.');
            setProgress(null); // Hide progress on error
            setIsLoading(false); // Stop loading on error
        }
    };

    const handleApplyEdit = async () => {
        if (!prompt.trim()) {
            setToastError('Por favor, descreva a edição desejada.');
            return;
        }
        if (!image1) {
            setToastError('Por favor, carregue uma imagem para editar.');
            return;
        }
        if (isComposeMode && !image2) {
            setToastError('Por favor, carregue a segunda imagem para unir.');
            return;
        }
        setIsLoading(true);
        const stopProgress = startLoadingProgress(["Aplicando magia digital...", "Ajustando a realidade...", "Processando sua obra-prima..."]);
        
        try {
            const result = await editImageWithGemini(prompt, activeEditFunc, image1, image2 ?? undefined);
            setNewImageResult(result, image1Preview);
        } catch (error) {
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Ocorreu um erro desconhecido.');
        } finally {
            stopProgress();
            finishLoadingProgress();
        }
    };
    
    const handleEnhancePrompt = async () => {
        if (!prompt.trim()) {
            setToastError('Digite um prompt para melhorar.');
            return;
        }

        const referenceImageForEnhance = mode === Mode.Create ? referenceImages[0] : image1;

        setIsEnhancingPrompt(true);
        try {
            const enhanced = await enhancePromptWithGemini(prompt, referenceImageForEnhance || undefined);
            setPrompt(enhanced);
        } catch (error) {
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Falha ao melhorar o prompt.');
        } finally {
            setIsEnhancingPrompt(false);
        }
    };

    const handleUpscale = async () => {
        const currentImage = editHistory[currentHistoryIndex].image;
        if (!currentImage) {
            setToastError('Nenhuma imagem para ampliar.');
            return;
        }
        setIsUpscaling(true);
        const stopProgress = startLoadingProgress(["Aumentando a resolução...", "Adicionando detalhes...", "Deixando tudo mais nítido..."]);
        try {
            const imageFile = await dataUrlToImageFile(currentImage, 'upscale.png');
            const result = await upscaleImageWithGemini(imageFile, upscaleValue);
            setNewImageResult(result, currentImage);
        } catch (error) {
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Ocorreu um erro ao ampliar.');
        } finally {
            stopProgress();
            finishLoadingProgress();
        }
    };
    
    const handleGenerateVariations = async () => {
        if (!lastGenerationData) {
            setToastError('Gere uma imagem primeiro para criar variações.');
            return;
        }
        setIsGeneratingVariations(true);
        const stopProgress = startLoadingProgress(["Explorando novas ideias...", "Remixando a realidade...", "Criando universos paralelos..."]);
        try {
            const results = await generateVariationsWithGemini(lastGenerationData.prompt, lastGenerationData.func, lastGenerationData.ratio, lastGenerationData.negativePrompt);
            setVariations(results);
        } catch (error) {
            console.error(error);
            setToastError(error instanceof Error ? error.message : 'Ocorreu um erro ao criar variações.');
        } finally {
            stopProgress();
            finishLoadingProgress();
        }
    };
    
    const handleWheel = useCallback((e: React.WheelEvent) => {
        if (!imageContainerRef.current) return;
        e.preventDefault();
        
        const rect = imageContainerRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const zoomFactor = 1.1;
        const oldZoom = zoom;
        const newZoom = e.deltaY < 0 ? oldZoom * zoomFactor : oldZoom / zoomFactor;
        const clampedZoom = Math.max(0.2, Math.min(10, newZoom));
        
        const newX = mouseX - (mouseX - pan.x) * (clampedZoom / oldZoom);
        const newY = mouseY - (mouseY - pan.y) * (clampedZoom / oldZoom);

        setZoom(clampedZoom);
        setPan({ x: newX, y: newY });
    }, [zoom, pan]);
    
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        panState.current = {
            isPanning: true,
            startX: e.clientX,
            startY: e.clientY,
            startPanX: pan.x,
            startPanY: pan.y,
        };
    }, [pan]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (!panState.current.isPanning) return;
        e.preventDefault();
        const dx = e.clientX - panState.current.startX;
        const dy = e.clientY - panState.current.startY;
        setPan({
            x: panState.current.startPanX + dx,
            y: panState.current.startPanY + dy,
        });
    }, []);

    const handleMouseUp = useCallback(() => {
        panState.current.isPanning = false;
    }, []);

    const zoomToCenter = (newZoomLevel: number) => {
        if (!imageContainerRef.current) return;
        const rect = imageContainerRef.current.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const oldZoom = zoom;
        const clampedZoom = Math.max(0.2, Math.min(10, newZoomLevel));
        
        const newX = centerX - (centerX - pan.x) * (clampedZoom / oldZoom);
        const newY = centerY - (centerY - pan.y) * (clampedZoom / oldZoom);
        
        setZoom(clampedZoom);
        setPan({ x: newX, y: newY });
    };

    const handleZoomIn = () => zoomToCenter(zoom * 1.5);
    const handleZoomOut = () => zoomToCenter(zoom / 1.5);
    const handleResetZoom = () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    };

    const handleHistoryClick = (item: GenerationHistoryItem) => {
        setPrompt(item.prompt);
        setNegativePrompt(item.negativePrompt || '');
        setActiveCreateFunc(item.createFunction);
        setAspectRatio(item.aspectRatio);
        setNewImageResult(item.imageUrl, null);
        setMode(Mode.Create);
    };

    const handleEffectChange = (effect: keyof Effects, value: number) => {
        setEffects(prev => ({...prev, [effect]: value}));
    };
    
    const handleEffectCommit = () => {
        addStateToHistory({ image: generatedImage, effects });
    };

    const undo = () => {
        if (currentHistoryIndex > 0) {
            const newIndex = currentHistoryIndex - 1;
            setCurrentHistoryIndex(newIndex);
            const state = editHistory[newIndex];
            setGeneratedImage(state.image);
            setEffects(state.effects);
        }
    };
    
    const redo = () => {
        if (currentHistoryIndex < editHistory.length - 1) {
            const newIndex = currentHistoryIndex + 1;
            setCurrentHistoryIndex(newIndex);
            const state = editHistory[newIndex];
            setGeneratedImage(state.image);
            setEffects(state.effects);
        }
    };
    
    const resetEffects = () => {
        setEffects(initialEffects);
        addStateToHistory({ image: generatedImage, effects: initialEffects });
    };

    const filterCss = useMemo(() => {
        const { blur, brightness, contrast, sepia } = effects;
        return `blur(${blur}px) brightness(${brightness}%) contrast(${contrast}%) sepia(${sepia}%)`;
    }, [effects]);
    
    const handleExport = async (format: 'jpeg' | 'png', quality: number) => {
        if (!generatedImage) return;
        const finalImage = await applyEffectsToImage(generatedImage, filterCss, `image/${format}`, quality);
        const link = document.createElement('a');
        link.download = `art_studio_${Date.now()}.${format}`;
        link.href = finalImage;
        link.click();
        setIsExportModalOpen(false);
    };
    
    const MainButton = () => {
        const isVideoMode = mode === Mode.Create && activeCreateFunc === CreateFunction.Video;
        const text = isVideoMode ? "Gerar Vídeo" : (mode === Mode.Create ? "Gerar" : "Aplicar Edição");
        const action = isVideoMode ? handleGenerateVideo : (mode === Mode.Create ? handleGenerate : handleApplyEdit);
        const isDisabled = isLoading;

        return (
            <button
                onClick={action}
                disabled={isDisabled}
                className="w-full mt-auto bg-lime-500 text-slate-900 font-bold py-3 px-4 rounded-lg flex items-center justify-center transition-all duration-200 hover:bg-lime-400 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed"
            >
                {isDisabled ? (
                    <>
                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span className="animate-pulse">Processando...</span>
                    </>
                ) : (
                    <>
                        <Icon name="sparkles" className="w-5 h-5 mr-2" />
                        {text}
                    </>
                )}
            </button>
        )
    };
    
    const handleModeChange = (newMode: Mode) => {
        if (mode === newMode) return;
        setMode(newMode);
        // Reset state
        setGeneratedImage(null);
        setVideoBlobUrl(null);
        setBeforeImage(null);
        setVariations([]);
        setEffects(initialEffects);
        setEditHistory([{ image: null, effects: initialEffects }]);
        setCurrentHistoryIndex(0);
        setImage1(null);
        setImage1Preview(null);
        setImage2(null);
        setImage2Preview(null);
        setReferenceImages([]);
        setReferenceImagePreviews([]);
        setVideoReferenceImage(null);
        setVideoReferencePreview(null);
        setNegativePrompt('');
    }

    return (
        <div className="min-h-screen bg-black text-gray-100 flex flex-col lg:flex-row">
            {/* Left Panel */}
            <aside className="w-full lg:w-96 bg-gray-900/70 backdrop-blur-sm border-r border-gray-800/50 p-6 flex flex-col space-y-6 overflow-y-auto" style={{ scrollbarGutter: 'stable' }}>
                <header>
                    <h1 className="text-xl font-bold text-lime-400">GALERA DO PENES GOLA ALTA</h1>
                    <p className="text-sm text-gray-400">Estúdio de Arte com IA</p>
                </header>

                <div className="flex bg-gray-900/80 p-1 rounded-lg">
                    <button onClick={() => handleModeChange(Mode.Create)} className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors ${mode === Mode.Create ? 'bg-lime-500 text-slate-900' : 'hover:bg-gray-800/50'}`}>Criar</button>
                    <button onClick={() => handleModeChange(Mode.Edit)} className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors ${mode === Mode.Edit ? 'bg-lime-500 text-slate-900' : 'hover:bg-gray-800/50'}`}>Editar</button>
                </div>
                
                <div className="relative">
                    <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={mode === Mode.Create ? "Descreva sua visão..." : "Descreva a edição..."} rows={4} className="w-full bg-gray-900/60 border border-gray-700/50 rounded-lg p-3 pr-10 text-sm focus:ring-2 focus:ring-lime-500 focus:border-lime-500 transition-colors"></textarea>
                    <button
                        onClick={handleEnhancePrompt}
                        disabled={isEnhancingPrompt}
                        className="absolute bottom-2.5 right-2.5 p-1.5 rounded-full text-lime-400 bg-gray-800/50 hover:bg-gray-700/80 disabled:bg-gray-900 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
                        title="Melhorar Prompt com IA"
                    >
                        {isEnhancingPrompt ? (
                            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        ) : (
                            <Icon name="sparkles" className="w-5 h-5" />
                        )}
                    </button>
                </div>

                {mode === Mode.Create ? (
                    <>
                        <CollapsibleSection title="Opções Avançadas">
                            <div>
                                <label className="block text-sm font-medium text-gray-300 mb-1">Prompt Negativo</label>
                                <textarea 
                                    value={negativePrompt} 
                                    onChange={(e) => setNegativePrompt(e.target.value)} 
                                    placeholder="Ex: texto, marcas d'água, feio..." 
                                    rows={2} 
                                    className="w-full bg-gray-900/60 border border-gray-700/50 rounded-lg p-3 text-sm focus:ring-2 focus:ring-lime-500 focus:border-lime-500 transition-colors"
                                ></textarea>
                            </div>
                        </CollapsibleSection>
                        <div className="grid grid-cols-3 gap-2">
                            {createFunctions.map(f => <FunctionCard key={f.id} {...f} isActive={activeCreateFunc === f.id} onClick={() => {
                                 if (activeCreateFunc === CreateFunction.Video && f.id !== CreateFunction.Video) {
                                    setVideoReferenceImage(null);
                                    setVideoReferencePreview(null);
                                }
                                setActiveCreateFunc(f.id)
                            }} />)}
                        </div>
                        {activeCreateFunc === CreateFunction.Video ? (
                            <>
                                <CollapsibleSection title="Configurações de Vídeo" defaultOpen>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-300 mb-1">Duração: {videoDuration}s</label>
                                        <input type="range" min="2" max="15" value={videoDuration} onChange={e => setVideoDuration(Number(e.target.value))} />
                                    </div>
                                    <div className="mt-4">
                                        <label className="block text-sm font-medium text-gray-300 mb-2">FPS (Quadros/s)</label>
                                        <div className="grid grid-cols-3 gap-2">
                                            {[12, 24, 30].map(fps => (
                                                <button key={fps} onClick={() => setVideoFps(fps)} className={`p-2 border rounded-md text-sm font-semibold transition-colors ${videoFps === fps ? 'bg-gray-800/60 border-lime-500/80 text-lime-400' : 'bg-gray-900/60 border-gray-700/50 hover:bg-gray-800/60'}`}>{fps}</button>
                                            ))}
                                        </div>
                                    </div>
                                </CollapsibleSection>
                                <CollapsibleSection title="Imagem de Referência (Opcional)">
                                {videoReferencePreview ? (
                                    <div className="relative group aspect-video">
                                        <img src={videoReferencePreview} alt="Referência para vídeo" className="w-full h-full object-cover rounded-md" />
                                        <button
                                            onClick={handleRemoveVideoReferenceImage}
                                            className="absolute top-1 right-1 bg-black/60 rounded-full p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                            title="Remover imagem"
                                        >
                                            <Icon name="close" className="w-4 h-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <UploadArea
                                        id="video-ref-image"
                                        title="Imagem de Referência"
                                        onImageSelect={(file) => handleSelectFile(file, setVideoReferenceImage, setVideoReferencePreview, 'video-ref-image')}
                                        previewUrl={null}
                                        isUploading={isUploading['video-ref-image']}
                                    />
                                )}
                                </CollapsibleSection>
                            </>
                        ) : (
                            <>
                                <CollapsibleSection title="Configurações" defaultOpen>
                                    <label className="text-sm font-medium text-gray-300">Proporção</label>
                                    <div className="grid grid-cols-5 gap-2">
                                        {aspectRatios.map(ar => (
                                            <button key={ar.id} onClick={() => setAspectRatio(ar.id)} className={`p-1 border rounded-md text-xs font-semibold aspect-square flex items-center justify-center transition-colors ${aspectRatio === ar.id ? 'bg-gray-800/60 border-lime-500/80 text-lime-400' : 'bg-gray-900/60 border-gray-700/50 hover:bg-gray-800/60'}`}>{ar.name}</button>
                                        ))}
                                    </div>
                                </CollapsibleSection>
                                <CollapsibleSection title="Imagens de Referência (Opcional)">
                                    <div className="grid grid-cols-4 gap-2 items-center">
                                        {referenceImagePreviews.map((preview, index) => {
                                            const isBeingDragged = draggedItemIndex === index;
                                            const isDropTarget = dragOverItemIndex === index;

                                            return (
                                                <div
                                                    key={preview}
                                                    draggable
                                                    onDragStart={(e) => handleDragStart(e, index)}
                                                    onDragEnter={(e) => handleDragEnter(e, index)}
                                                    onDragOver={handleDragOver}
                                                    onDragLeave={handleDragLeave}
                                                    onDrop={(e) => handleDrop(e, index)}
                                                    onDragEnd={handleDragEnd}
                                                    className={`relative group aspect-square cursor-move transition-all duration-200 rounded-md
                                                        ${isBeingDragged ? 'opacity-50 scale-110 shadow-2xl shadow-lime-500/40 z-10' : ''}
                                                        ${isDropTarget ? 'ring-2 ring-lime-400 ring-dashed' : ''}
                                                    `}
                                                    title="Arraste para reordenar"
                                                >
                                                    <img src={preview} alt={`Referência ${index + 1}`} className="w-full h-full object-cover rounded-md pointer-events-none" />
                                                    <button
                                                        onClick={() => handleRemoveReferenceImage(index)}
                                                        className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                                        title="Remover imagem"
                                                    >
                                                        <Icon name="close" className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                        {referenceImages.length < 5 && (
                                            <UploadArea
                                                id="ref-image"
                                                title="Adicionar"
                                                onImageSelect={handleAddReferenceImage}
                                                previewUrl={null}
                                                isUploading={isUploading['ref-image']}
                                                isDual
                                            />
                                        )}
                                    </div>
                                    {referenceImages.length > 0 && (
                                        <p className="text-xs text-gray-400 mt-2">Você pode adicionar até 5 imagens de referência.</p>
                                    )}
                                </CollapsibleSection>
                            </>
                        )}
                        <HistoryPanel history={generationHistory} onHistoryClick={handleHistoryClick} />
                    </>
                ) : ( // Edit Mode
                    <>
                        <div className="grid grid-cols-4 gap-2">
                            {editFunctions.map(f => <FunctionCard key={f.id} {...f} isActive={activeEditFunc === f.id} onClick={() => setActiveEditFunc(f.id)} />)}
                        </div>
                        <div className={`grid gap-4 ${isComposeMode ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            <UploadArea id="image1" title="Imagem Base" onImageSelect={(file) => handleSelectFile(file, setImage1, setImage1Preview, 'image1')} previewUrl={image1Preview} isUploading={isUploading['image1']} isDual={isComposeMode}/>
                            {isComposeMode && <UploadArea id="image2" title="Imagem para Unir" onImageSelect={(file) => handleSelectFile(file, setImage2, setImage2Preview, 'image2')} previewUrl={image2Preview} isUploading={isUploading['image2']} isDual/>}
                        </div>
                        <CollapsibleSection title="Ajustes e Efeitos">
                            <EffectSlider label="Desfoque" value={effects.blur} min={0} max={20} unit="px" onChange={v => handleEffectChange('blur', v)} onCommit={handleEffectCommit} />
                            <EffectSlider label="Brilho" value={effects.brightness} min={0} max={200} unit="%" onChange={v => handleEffectChange('brightness', v)} onCommit={handleEffectCommit} />
                            <EffectSlider label="Contraste" value={effects.contrast} min={0} max={200} unit="%" onChange={v => handleEffectChange('contrast', v)} onCommit={handleEffectCommit} />
                            <EffectSlider label="Sépia" value={effects.sepia} min={0} max={100} unit="%" onChange={v => handleEffectChange('sepia', v)} onCommit={handleEffectCommit} />
                        </CollapsibleSection>
                    </>
                )}
                
                <MainButton />
            </aside>

            {/* Right Panel */}
            <main className="flex-1 flex flex-col p-6 lg:p-10 items-center justify-center relative overflow-hidden">
                <div className="w-full h-full max-w-5xl max-h-[80vh] flex items-center justify-center">
                    {isLoading || isUpscaling || isGeneratingVariations ? (
                        <ProgressBar progress={progress ?? 0} message={progressMessage} />
                    ) : beforeImage && generatedImage ? (
                        <div style={{filter: filterCss}} className="w-full h-full">
                            <BeforeAfterSlider before={beforeImage} after={generatedImage} />
                        </div>
                    ) : videoBlobUrl ? (
                        <video src={videoBlobUrl} controls autoPlay loop muted className="max-w-full max-h-full object-contain rounded-lg shadow-2xl shadow-black/30" />
                    ) : generatedImage ? (
                        <div 
                            ref={imageContainerRef} 
                            className="w-full h-full relative overflow-hidden cursor-grab active:cursor-grabbing"
                            onWheel={handleWheel}
                            onMouseDown={handleMouseDown}
                            onMouseMove={handleMouseMove}
                            onMouseUp={handleMouseUp}
                            onMouseLeave={handleMouseUp}
                        >
                            <div
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                                    transition: 'transform 0.1s ease-out'
                                }}
                            >
                                <img src={generatedImage} alt="Generated art" className="w-full h-full object-contain" style={{ filter: filterCss }} draggable={false} />
                            </div>
                            <div className="absolute bottom-4 right-4 bg-black/50 backdrop-blur-md p-1 rounded-lg border border-gray-700/50 flex flex-col items-center space-y-1 z-10">
                                <button onClick={handleZoomIn} title="Ampliar" className="p-1.5 rounded-md hover:bg-gray-800 transition-colors"><Icon name="zoom-in" className="w-5 h-5"/></button>
                                <button onClick={handleResetZoom} title="Resetar Zoom" className="p-1.5 rounded-md hover:bg-gray-800 text-xs font-bold w-full transition-colors">{Math.round(zoom * 100)}%</button>
                                <button onClick={handleZoomOut} title="Reduzir" className="p-1.5 rounded-md hover:bg-gray-800 transition-colors"><Icon name="zoom-out" className="w-5 h-5"/></button>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center text-gray-500">
                           <Icon name="image" className="w-24 h-24 mx-auto mb-4" />
                            <h2 className="text-2xl font-semibold text-gray-400">Sua arte aparecerá aqui</h2>
                            <p className="mt-2">{mode === Mode.Create ? "Use os controles à esquerda para começar a criar." : "Carregue uma imagem para começar a editar."}</p>
                        </div>
                    )}
                </div>

                {videoBlobUrl && !isLoading && (
                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center space-x-2 bg-black/50 backdrop-blur-md p-2 rounded-lg border border-gray-700/50">
                        <a href={videoBlobUrl} download={`video_studio_${Date.now()}.mp4`} title="Download" className="p-2 rounded-md hover:bg-gray-800 flex items-center space-x-2 px-3">
                            <Icon name="download" className="w-5 h-5"/>
                            <span className="text-sm font-semibold">Download</span>
                        </a>
                    </div>
                )}
                
                {generatedImage && !videoBlobUrl && !isLoading && (
                     <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center space-x-4">
                        {/* Main Controls */}
                        <div className="flex items-center space-x-2 bg-black/50 backdrop-blur-md p-2 rounded-lg border border-gray-700/50">
                            {mode === Mode.Edit && (
                                <>
                                    <button onClick={undo} disabled={currentHistoryIndex === 0} title="Desfazer" className="p-2 rounded-md hover:bg-gray-800 disabled:text-gray-600 disabled:cursor-not-allowed"><Icon name="undo" className="w-5 h-5"/></button>
                                    <button onClick={redo} disabled={currentHistoryIndex === editHistory.length - 1} title="Refazer" className="p-2 rounded-md hover:bg-gray-800 disabled:text-gray-600 disabled:cursor-not-allowed"><Icon name="redo" className="w-5 h-5"/></button>
                                    <button onClick={resetEffects} title="Resetar Efeitos" className="p-2 rounded-md hover:bg-gray-800"><Icon name="reset" className="w-5 h-5"/></button>
                                    <div className="w-px h-6 bg-gray-700"></div>
                                </>
                            )}
                            {lastGenerationData && (
                                <button onClick={handleGenerateVariations} title="Gerar Variações" className="p-2 rounded-md hover:bg-gray-800"><Icon name="variations" className="w-5 h-5"/></button>
                            )}
                            <button onClick={() => setIsExportModalOpen(true)} title="Exportar" className="p-2 rounded-md hover:bg-gray-800"><Icon name="download" className="w-5 h-5"/></button>
                        </div>

                        {/* Upscale Controls */}
                        <div className="flex items-center space-x-2 bg-black/50 backdrop-blur-md p-2 rounded-lg border border-gray-700/50">
                            <span className="text-sm font-medium text-gray-300 px-2">Ampliar:</span>
                            { [2,4,'4K'].map(val => <button key={val} onClick={() => setUpscaleValue(val as any)} className={`px-3 py-1 text-sm rounded-md transition-colors ${upscaleValue === val ? 'bg-lime-500 text-slate-900 font-semibold' : 'bg-gray-800 hover:bg-gray-700'}`}>{val}x</button>)}
                            <div className="w-px h-6 bg-gray-700 mx-1"></div>
                             <button onClick={handleUpscale} disabled={isUpscaling} className="p-2 rounded-md hover:bg-gray-800 flex items-center space-x-2 px-3 disabled:text-gray-600 disabled:cursor-not-allowed" title="Aplicar Ampliação">
                                {isUpscaling ? (
                                    <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                       <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                       <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                 ) : (
                                    <Icon name="4k" className="w-5 h-5"/>
                                 )}
                                 <span className="text-sm font-semibold">Aplicar</span>
                             </button>
                        </div>
                     </div>
                )}
                
                {variations.length > 0 && !isGeneratingVariations && (
                    <div className="absolute top-6 right-6 w-48 space-y-2">
                        <h3 className="text-sm font-semibold text-gray-300">Variações</h3>
                        <div className="grid grid-cols-2 gap-2">
                            {variations.map((v, i) => (
                                <img key={i} src={v} onClick={() => setNewImageResult(v, generatedImage)} alt={`Variation ${i+1}`} className="aspect-square w-full object-cover rounded-md cursor-pointer transition-transform hover:scale-105" />
                            ))}
                        </div>
                    </div>
                )}
            </main>

            <ExportModal 
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                onExport={handleExport}
                format={exportFormat} setFormat={setExportFormat}
                quality={exportQuality} setQuality={setExportQuality}
            />

            <div className="fixed top-5 right-5 z-50 space-y-3">
                {toasts.map(toast => (
                    <Toast key={toast.id} message={toast.message} type={toast.type} onDismiss={() => {}}/>
                ))}
            </div>
        </div>
    );
}
