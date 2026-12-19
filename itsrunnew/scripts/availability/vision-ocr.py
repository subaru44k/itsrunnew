"""Private Mac-only OCR. Coordinates use Vision's normalized lower-left origin."""
import json
import sys
from pathlib import Path

import Vision
from Foundation import NSURL

def recognize(path):
    request = Vision.VNRecognizeTextRequest.alloc().init()
    request.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
    request.setRecognitionLanguages_(["ja-JP", "en-US"])
    request.setUsesLanguageCorrection_(False)
    handler = Vision.VNImageRequestHandler.alloc().initWithURL_options_(
        NSURL.fileURLWithPath_(str(Path(path).resolve())), {})
    ok, error = handler.performRequests_error_([request], None)
    if not ok:
        raise ValueError("Vision could not read image")
    rows = []
    for result in request.results():
        candidate = result.topCandidates_(1)[0]
        (x, y), (width, height) = result.boundingBox()
        rows.append(dict(text=str(candidate.string()), confidence=round(candidate.confidence(), 3),
                         box=[round(n, 4) for n in (x, y, width, height)]))
    return rows

if __name__ == '__main__':
    print(json.dumps(recognize(sys.argv[1]), ensure_ascii=False))
