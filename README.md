<p align="center">
  <img src="docs/assets/acne-care-banner.svg" alt="acne-care — 사진으로 남기는 나의 피부 기록" width="100%">
</p>

<h1 align="center">acne-care</h1>

<p align="center">
  <strong>AI 기반 여드름 탐지 및 피부 상태 모니터링 시스템</strong><br>
  얼굴 사진을 분석하고, 촬영 기록을 모아 시간에 따른 탐지 결과를 비교하는 웹앱입니다.
</p>

<p align="center">
  <a href="https://youtube.com/shorts/VC3mpvTDcXo">시연 영상</a> ·
  <a href="#발표-및-보고서">발표 및 보고서</a> ·
  <a href="#주요-기능">주요 기능</a> ·
  <a href="#모델-성능">모델 성능</a> ·
  <a href="#시작하기">시작하기</a>
</p>

## 서비스 미리보기

<p align="center">
  <img src="docs/assets/screenshots/app-welcome.png" alt="acne-care 모바일 시작화면" width="200">
  &nbsp;
  <img src="docs/assets/screenshots/app-report.png" alt="세 기록의 탐지 개수가 16개, 8개, 4개로 표시된 비교 리포트" width="510">
</p>

<p align="center"><sub>시작화면과 비교 리포트 · 시연용 예시이며 실제 치료·경과 관찰 자료가 아닙니다.</sub></p>

**[시연 영상 보기](https://youtube.com/shorts/VC3mpvTDcXo)**

## 프로젝트 소개

acne-care는 같은 사람의 피부 사진을 촬영일별로 보관하고 탐지 결과를 비교하기 위한 바이오헬스 캡스톤 프로젝트입니다. 사진 한 장의 분석부터 기록 조회, 여러 기록 비교와 리포트까지 하나의 웹앱으로 연결했습니다.

공개 데이터의 라벨 누락과 중복을 정비하고, 입력 크기·추가 데이터 증강·외부 데이터 추가 실험으로 모델을 비교했습니다. 학습한 YOLO11n 모델을 서비스에 연결해 사진 속 탐지 위치와 개수를 확인할 수 있도록 구현했습니다. 의료 진단이나 피부의 호전·악화 판정을 제공하지 않습니다.

## 주요 기능

| 기능 | 설명 |
|---|---|
| 사진 업로드·촬영 | 사진을 선택하거나 지원하는 휴대폰 브라우저에서 촬영합니다. 촬영일·촬영 조건·메모를 함께 남길 수 있습니다. |
| 탐지 결과 확인 | 여드름으로 탐지한 위치와 개수를 표시합니다. 원본 사진으로 전환하거나 상자를 선택해 해당 영역을 확대합니다. |
| 기록 조회·관리 | 저장한 사진과 결과를 다시 열고, 메모를 수정하거나 확인 창을 거쳐 기록과 관련 사진을 삭제합니다. |
| 여러 기록 비교 | 사진 타임라인과 탐지 개수 그래프를 제공합니다. 촬영일 간격과 기록별 분석 설정의 차이도 확인합니다. |
| 비교 리포트 | 사진·그래프·개수 차이와 설명을 모아 보여줍니다. 브라우저 인쇄와 PDF 저장을 지원합니다. |

<p align="center">
  <img src="docs/assets/screenshots/app-analysis.png" alt="탐지 위치와 개수를 보여주는 사진 분석 결과 화면" width="100%">
</p>

<details>
<summary>여러 기록 비교 화면 펼쳐 보기</summary>

<p align="center">
  <img src="docs/assets/screenshots/app-comparison.png" alt="탐지 개수 16개, 8개, 4개의 그래프와 세 사진의 타임라인" width="100%">
</p>

사진 속 개수 차이는 실제 치료 효과를 뜻하지 않습니다.

</details>

리포트 설명은 저장된 탐지 결과와 사용자가 남긴 촬영 조건을 기준으로 구성합니다. 생성형 AI 상담이나 질환 원인 추정 기능은 포함하지 않습니다.

## 기술 구성

| 영역 | 사용 기술 |
|---|---|
| 웹 화면 | HTML·CSS·JavaScript로 구현하며 PC·휴대폰 화면에 대응합니다. |
| 웹 서버 | FastAPI가 API와 웹 화면을 같은 주소에서 제공합니다. |
| 모델 추론 | Ultralytics YOLO11n과 PyTorch를 사용합니다. 기본 웹앱 추론 장치는 로컬 CPU입니다. |
| 기록 저장 | SQLite에 분석 결과를 저장하고 사진은 로컬 파일로 보관합니다. |
| 모델 학습 | 학교 서버의 NVIDIA RTX A5000에서 수행했습니다. |

```mermaid
flowchart LR
    A[공개 데이터 검사·라벨 보완] --> B[데이터셋 구성]
    B --> C[YOLO11n 학습·평가]
    C --> D[학습 가중치]
    E[사진 업로드·촬영] --> F[FastAPI · 모델 추론]
    D --> F
    F --> G[SQLite · 로컬 사진 저장]
    G --> H[기록 조회·비교·리포트]
```

학습과 웹앱 실행을 분리했습니다. 사진 분석과 기록 조회에는 학습 데이터셋이나 학교 GPU 접속이 필요하지 않습니다.

## 데이터 준비

기존 Kaggle 데이터의 Validation·Test를 직접 검토해 라벨 누락이 있는 이미지 26장을 수정했습니다. 부적합한 Validation 이미지 2장과 Train에 중복된 Test 이미지 1장을 제외해 `dataset-v2`를 구성했습니다.

이후 외부 데이터 2,047장을 자동 검사하고 일부 라벨을 직접 검토·편집했습니다. 검토를 완료한 이미지의 수정 라벨을 반영했으며 나머지는 기존 라벨을 유지했습니다. 기존 분할은 보존하고 외부 이미지를 파일명과 이미지 유사도에 따라 묶어 다시 나눠 `dataset-v3`를 구성했습니다.

| 데이터 구성 | Train | Validation | Test |
|---|---:|---:|---:|
| 기존 dataset-v2 | 823 | 54 | 47 |
| 추가 외부 데이터 | 1,433 | 307 | 307 |
| 통합 dataset-v3 | **2,256** | **361** | **354** |

위 구성은 2026년 11월 10일 비교 실험에 사용한 데이터입니다. 외부 라벨은 일부만 직접 검토했으며, 동일 인물의 분할 간 중복 여부는 확인하지 못했습니다. 출처와 클래스 변환, 라벨 보완 방법은 [데이터 관리 안내](data/README.md)에 정리했습니다.

## 모델 성능

두 모델의 탐지 기준 점수를 공통 Validation 361장에서 각각 선택한 뒤 **동일 Test 354장**에서 비교했습니다. 다음은 2026년 11월 10일의 실험 결과입니다.

| 모델 | F1 ↑ | 사진당 개수 오차 ↓ | mAP50–95 ↑ |
|---|---:|---:|---:|
| dataset-v2 학습 모델 | 0.422 | 2.282개 | 0.150 |
| dataset-v3 학습 모델 | **0.536** | **1.718개** | **0.217** |

F1은 정밀도와 재현율을 함께 보는 지표입니다. 사진당 개수 오차(Count MAE)는 정답 개수와 탐지 개수의 절대 차이를 평균한 값입니다. mAP50–95는 여러 상자 겹침 기준의 탐지 성능입니다. ↑는 높을수록, ↓는 낮을수록 좋다는 뜻입니다.

외부 Test에서 개선 폭이 컸지만 기존 Test 47장의 F1은 0.652에서 0.643으로 낮아졌습니다. 외부 Test 307장 중 사람이 라벨을 검토한 사진은 89장입니다. 결과를 일반적인 피부 사진 전체의 성능으로 단정하지 않습니다.

<details>
<summary>모델 실험과 선택 근거 펼쳐 보기</summary>

YOLO11n의 기본 비교 조건은 입력 크기 640, 50 epoch, 배치 크기 8, seed 42입니다. 입력 크기 실험에서는 832로 변경했습니다.

| 실험 | 확인한 결과 |
|---|---|
| [dataset-v2 기준 모델](docs/experiments/yolo11n-dataset-v2-control.md) | 수정한 데이터로 재학습했을 때 이전 가중치보다 Validation과 Test의 주요 지표가 개선됐습니다. |
| [입력 크기 비교](docs/experiments/yolo11n-imgsz832-experiment.md) | 832 모델의 Validation F1과 작은 병변 Recall이 낮아져 입력 크기 640을 유지했습니다. |
| [추가 증강 비교](docs/experiments/yolo11n-augmentation-experiment.md) | 기본 증강에 대비·회전·안전 크롭을 각각 추가했지만 Validation F1이 개선되지 않아 채택하지 않았습니다. |
| [외부 데이터 추가](docs/experiments/yolo11n-dataset-v3-comparison.md) | 통합 Test와 외부 Test에서 개선된 dataset-v3 학습 모델을 웹앱의 기본 모델로 연결했습니다. |

입력 크기와 추가 증강 실험은 Validation에서 조건을 비교했고 Test 평가를 진행하지 않았습니다. 최종 비교의 전체 수치와 조건은 [비교 기록](docs/experiments/yolo11n-dataset-v3-comparison.md)과 [집계 JSON](docs/experiments/yolo11n-dataset-v3-comparison.json)에 보관합니다. 실제 서비스의 가중치 경로·확인값과 탐지 설정은 [모델 설정](models/detector-baseline.yaml)에서 관리합니다.

</details>

## 시작하기

Python 3.11 이상과 별도로 보관한 학습 모델 가중치가 필요합니다. 가중치는 Git에 포함하지 않으므로 [모델 관리 안내](models/README.md)에 따라 준비합니다. 아래 명령은 저장소 최상위 폴더에서 실행하며, 기존 `.venv/training` 환경이 준비돼 있다고 가정합니다. 처음 설치한다면 [환경 구성 안내](docs/web-service.md#실행-환경)부터 진행합니다.

```bash
.venv/training/bin/python -m pip install -r backend/requirements-service.txt
PYTHONPATH=backend/src .venv/training/bin/python -m acne_care.api --port 8000
```

서버를 실행한 컴퓨터에서 **[http://127.0.0.1:8000/](http://127.0.0.1:8000/)**을 엽니다. 기본 기록은 `uploads/service/`에 저장합니다. 백업할 때는 SQLite DB와 사진 폴더를 함께 보관합니다.

<details>
<summary>휴대폰 접속과 자동 테스트 안내 펼쳐 보기</summary>

Mac과 휴대폰을 같은 개인 Wi-Fi에 연결한 뒤 Mac에서 실행합니다.

```bash
sh scripts/run_mobile.sh
```

터미널에 나온 주소를 휴대폰에서 엽니다. **휴대폰 미리보기는 서버 종료 시 임시 사진과 기록을 지웁니다.** 카메라 동작과 접속 방법은 [휴대폰 접속 안내](docs/web-service.md#휴대폰-접속과-촬영)를 참고합니다.

자동 테스트는 다음 명령으로 실행합니다. JavaScript 테스트에는 Node.js 22 이상이 필요하며 웹앱 사용에는 필요하지 않습니다.

```bash
PYTHONPATH=backend/src .venv/training/bin/python -m unittest discover -s backend/tests
node --experimental-default-type=module --test web/tests/*.test.mjs
```

</details>

## 저장소 구조

| 경로 | 역할 |
|---|---|
| `web/` | 사진 분석·기록 관리·비교·리포트 화면을 구현합니다. |
| `backend/` | API, 분석·비교 로직, YOLO·SQLite 연결과 공통 데이터 처리 코드, 테스트를 둡니다. |
| `ml/` | 데이터 검사·라벨 편집·학습·평가를 실행하는 명령 파일을 둡니다. |
| `data/` | 데이터 출처·준비 방법과 제외 목록을 관리합니다. |
| `models/` | 서비스 모델의 설정과 가중치 준비 방법을 관리합니다. |
| `docs/` | 실험 결과·검토 화면·실행 안내를 보관합니다. |
| `references/` | 이전 프로젝트의 모델 출처와 참고 정보를 보관합니다. |
| `scripts/` | 휴대폰 미리보기와 모델 가져오기 명령을 제공합니다. |

## 발표 및 보고서

중간·최종 발표 자료와 최종보고서를 확인할 수 있습니다.

| 구분 | 자료 |
|---|---|
| 중간발표 | [중간발표 PDF](docs/presentations/midterm-presentation.pdf) |
| 최종발표 | [최종발표 PDF](docs/presentations/final-presentation.pdf) |
| 최종보고서 | [최종보고서 PDF](docs/reports/final-report.pdf) |

## 한계와 참고자료

- 탐지 누락과 오탐이 있으며 조명·각도·거리와 보이는 피부 범위에 따라 결과가 달라질 수 있습니다.
- 상자 번호 뒤 값은 모델의 탐지 점수(confidence)이며 질병 확률이 아닙니다. 탐지 개수만으로 피부의 호전이나 악화를 판정하지 않습니다.
- 같은 사람인지 자동으로 확인하지 않습니다. 로그인 없는 개인용 로컬 프로토타입이며 공개 서비스 배포와 사용자별 기록 분리는 별도 과제입니다.
- 사용자 사진·데이터셋 원본·DB·모델 가중치는 Git에서 제외합니다. 데이터 출처별 라이선스 표시가 일치하지 않는 경우가 있어 원본 데이터를 재배포하지 않습니다.

프로젝트의 배경과 재사용 판단은 [이전 프로젝트 조사](docs/legacy-acne-cv-audit.md)에, 설치·사용·저장 설정은 [웹 서비스 실행 안내](docs/web-service.md)에 정리했습니다.
