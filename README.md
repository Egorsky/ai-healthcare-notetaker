# Doctor's notetaker

A quite simple application that takes notes from doctor in regards to the patient. 

It is a full-stack AI-powered healthcare application designed to transform unstructured clinical notes into structured medical information and human-readable clinical summaries.

The application combines Large Language Models (LLMs), structured data extraction, external pharmaceutical data retrieval, real-time streaming, and LLM observability within a single workflow.

The project's primary objective is to demonstrate how modern AI engineering techniques can help reduce the administrative burden associated with clinical documentation.

## Key Features

- **Clinical Data Extraction** — converts unstructured medical notes into structured clinical information using LLMs and Pydantic schemas.
- **Clinical Summary Generation** — generates organized, readable medical documentation from extracted information.
- **Medication Reference Retrieval** — retrieves medication names and related pharmaceutical products from the RxNorm API, maintained by the U.S. National Library of Medicine (NLM).
- **Documentation Gap Identification** — highlights potentially missing information in clinical notes for further review.
- **Structured LLM Outputs** — uses predefined data schemas to constrain and validate generated information.
- **Real-Time Response Streaming** — delivers generated content incrementally through Server-Sent Events (SSE).
- **LLM Observability** — integrates LangSmith for tracing, debugging, and monitoring LLM execution.
- **User Authentication** — integrates Clerk for user authentication and account management.
- **Cloud Deployment** — designed for deployment on Vercel using a serverless architect

## Application Architecture

The application uses a multi-stage LLM pipeline, separating
clinical information extraction from document generation.

```mermaid
flowchart TD
    A[Next.js Frontend] --> B[Clerk Authentication]
    B --> C[FastAPI Backend]
    C --> D[Clinical Data Extraction Chain]
    D --> E[Pydantic Structured Output]
    E --> F[Clinical Summary Generation Chain]
    C --> F
    F --> G[SSE Response Streaming]
    G --> H[Markdown Rendering]
    D -.-> I[LangSmith Tracing]
    F -.-> I
```

## How It Works

### 1. Clinical Data Extraction

The user provides unstructured clinical notes describing a medical visit.

A dedicated LLM extraction chain transforms the input into structured clinical information, including fields such as:

- Patient information
- Reported symptoms
- Vital signs
- Documented diagnoses
- Current medications
- Known allergies
- Documented treatment plans
- Follow-up instructions

Pydantic schemas define the expected output structure and validate the generated data.

### 2. External Medication Data Retrieval

Medication names identified during clinical data extraction are used to query the RxNorm REST API.

RxNorm provides standardized pharmaceutical terminology and identifiers maintained by the U.S. National Library of Medicine.

API endpoint:

```
https://rxnav.nlm.nih.gov/REST/drugs.json
```

Example request:

```http
GET https://rxnav.nlm.nih.gov/REST/drugs.json?name=ibuprofen
```

The application retrieves related medication products and their corresponding RxNorm Concept Unique Identifiers (RxCUIs).

Retrieved information is incorporated into the documentation as supplementary medication reference data.

This approach separates pharmaceutical data retrieval from LLM generation, reducing reliance on the model's internal knowledge for medication names.

Retrieved products are provided for reference purposes only. They are not treatment recommendations or suggested substitutions.

Official documentation: [RxNorm API](https://lhncbc.nlm.nih.gov/RxNav/APIs/)

### 3. Clinical Summary Generation

A separate LLM generation chain receives the extracted clinical information and relevant medication reference data.

The generation chain produces a structured Markdown document containing:

- Summary of the medical visit
- Documented clinical observations
- Medication references
- Documentation gaps requiring further review
- Follow-up information

Separating extraction from generation improves modularity, observability, and control over the information passed between pipeline stages.

### 4. Real-Time Streaming

The generated Markdown response is streamed from the Python backend to the Next.js frontend using Server-Sent Events (SSE).

Text chunks are transported using JSON-encoded SSE messages to preserve Markdown formatting, whitespace, and line breaks.

The frontend progressively renders the generated content using React Markdown.

### 5. LLM Observability

LangSmith is integrated into the application to provide visibility into the execution of LangChain pipelines.

The integration supports:

- LLM execution tracing
- Inspection of intermediate pipeline outputs
- Prompt debugging
- Token consumption monitoring
- Execution latency analysis
- Error investigation
- Model behavior analysis

Development and production tracing can be separated into dedicated LangSmith projects.

## Technology Stack

| Component | Technology |
|---|---|
| Programming Languages | Python, TypeScript |
| Frontend | Next.js, React |
| Backend | FastAPI |
| LLM Provider | OpenAI |
| LLM Orchestration | LangChain, LCEL |
| Structured Outputs | Pydantic |
| External Data Source | RxNorm REST API |
| HTTP Requests | Requests |
| LLM Observability | LangSmith |
| Authentication | Clerk |
| Styling | Tailwind CSS |
| Markdown Rendering | React Markdown |
| Response Streaming | Server-Sent Events (SSE) |
| Deployment | Vercel |
| Experimentation | Jupyter Notebook |

## Getting Started

### Prerequisites

- Python
- Node.js and npm
- OpenAI API key
- LangSmith API key
- Clerk account
- Vercel account for cloud deployment

### 1. Create a Python Virtual Environment

```bash
python -m venv .venv
```

Activate the environment on Windows using PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux:

```bash
source .venv/bin/activate
```

### 2. Install Python Dependencies

For development:

```bash
python -m pip install -r requirements-dev.txt
```

For production:

```bash
python -m pip install -r requirements.txt
```

Development dependencies are separated from production dependencies to avoid introducing unnecessary packages into the deployment environment.

### 3. Install Frontend Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root for the Python backend and local experiments.

```ini
OPENAI_API_KEY=your_openai_api_key

LANGSMITH_TRACING=true
LANGSMITH_API_KEY=your_langsmith_api_key
LANGSMITH_ENDPOINT=https://eu.api.smith.langchain.com
LANGSMITH_PROJECT=healthcare-app-tracing-dev
```

Configure Clerk using the appropriate Next.js environment file, such as `.env.local`:

```ini
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_publishable_key
CLERK_SECRET_KEY=your_secret_key
```

The RxNorm medication lookup endpoint used by the application does not require an API key for ordinary access.

Never commit API keys, secret credentials, or environment files containing secrets to version control.

### 5. Run the Application Locally

Install the Vercel CLI if necessary:

```bash
npm install -g vercel
```

Start the local development environment:

```bash
vercel dev
```

Open the application in your browser using the local URL displayed in the terminal.


## Medical Disclaimer

This application (repositorium) is an experimental AI engineering project developed
exclusively for educational, research, and demonstration purposes.

The application is not a certified medical device and is not
intended for clinical decision-making, diagnosis, treatment,
prescription, or medication recommendations.

AI-generated content may contain inaccuracies, omissions,
or hallucinations. Medication reference information retrieved
from external sources should not be interpreted as medical advice.

The application must not be relied upon as a substitute for
professional medical judgment.

Only synthetic or appropriately anonymized clinical data
should be used with this application.

The software is provided "as is", without warranties of any kind,
as described in the accompanying MIT License.

## Credits

This project was inspired by Ed Donner's AI Engineer Production Track and extended through independent experimentation with LangChain, structured LLM outputs, pharmaceutical data retrieval, and LLM observability.
