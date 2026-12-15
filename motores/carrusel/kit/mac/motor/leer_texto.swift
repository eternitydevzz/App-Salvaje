// Lee el texto de cada imagen con Vision (viene con macOS). Una línea por imagen: "<ruta>\t<texto>".
// Lo usa 'generar' para avisar si Codex devolvió los slides desordenados (pasó en ig_Dgda6SUgkIh, 03-12-2026).
import Foundation
import Vision

for ruta in CommandLine.arguments.dropFirst() {
    var texto = ""
    let pedir = VNRecognizeTextRequest { req, _ in
        texto = ((req.results as? [VNRecognizedTextObservation]) ?? [])
            .compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ")
    }
    pedir.recognitionLanguages = ["es-ES", "en-US"]
    try? VNImageRequestHandler(url: URL(fileURLWithPath: ruta)).perform([pedir])
    print("\(ruta)\t\(texto.replacingOccurrences(of: "\t", with: " "))")
}
