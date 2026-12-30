// Abre qualquer arquivo que os candidatos mandam e devolve uma imagem: JPG, PNG e WEBP pelo navegador, HEIC de iPhone e PDF por bibliotecas próprias.
import { endereco } from './pesados.js';
export const TETO = 4096; // lado maior com que a foto é trabalhada

const comeco = async blob => String.fromCharCode(...new Uint8Array(await blob.slice(0, 32).arrayBuffer()));
export const ehPdf = async blob => (await comeco(blob)).includes('%PDF');

export async function abrirImagem(blob) {
  try { return await createImageBitmap(blob); } catch (erro) {
    if (!/^....ftyp(hei|hev|mif|msf|avi)/s.test(await comeco(blob))) throw erro;
    const { default: libheif } = await import(endereco('terceiros/libheif/libheif-bundle.mjs')), leitor = new (libheif().HeifDecoder)();
    const [imagem] = leitor.decode(new Uint8Array(await blob.arrayBuffer())); if (!imagem) throw erro;
    const quadro = new ImageData(imagem.get_width(), imagem.get_height());
    await new Promise((pronto, falhou) => imagem.display(quadro, ok => ok ? pronto() : falhou(erro)));
    imagem.free(); return createImageBitmap(quadro);
  }
}

// Só a primeira página do PDF, a 300 pontos por polegada. Precisa da página do app: não roda dentro de um worker.
export async function abrirPdf(blob) {
  const pdfjs = await import(endereco('terceiros/pdfjs/pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc = endereco('terceiros/pdfjs/pdf.worker.min.mjs');
  const tarefa = pdfjs.getDocument({ data: await blob.arrayBuffer(), wasmUrl: new URL('../terceiros/pdfjs/wasm/', import.meta.url).href, isEvalSupported: false });
  try {
    const doc = await tarefa.promise, pagina = await doc.getPage(1), natural = pagina.getViewport({ scale: 1 }), tela = document.createElement('canvas');
    const visao = pagina.getViewport({ scale: Math.min(300 / 72, TETO / Math.max(natural.width, natural.height)) });
    tela.width = Math.round(visao.width); tela.height = Math.round(visao.height);
    await pagina.render({ canvas: tela, viewport: visao, background: '#fff' }).promise;
    return { imagem: await createImageBitmap(tela), paginas: doc.numPages };
  } finally { tarefa.destroy(); }
}
