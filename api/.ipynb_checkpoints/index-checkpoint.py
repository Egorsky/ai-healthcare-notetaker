import os
import requests
from fastapi import FastAPI, Depends  # type: ignore
from fastapi.responses import StreamingResponse  # type: ignore
from pydantic import BaseModel  # type: ignore
from fastapi_clerk_auth import ClerkConfig, ClerkHTTPBearer, HTTPAuthorizationCredentials  # type: ignore
from openai import OpenAI  # type: ignore
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langsmith import traceable

app = FastAPI()
llm = ChatOpenAI(model="gpt-5-nano")
clerk_config = ClerkConfig(jwks_url=os.getenv("CLERK_JWKS_URL"))
clerk_guard = ClerkHTTPBearer(clerk_config)


class Visit(BaseModel):
    patient_name: str
    date_of_visit: str
    notes: str

class ClinicalData(BaseModel):
    symptoms: list[str]
    diagnoses: list[str]
    medications: list[str]
    treatment_plan: list[str]
    missing_information: list[str]


system_prompt = """
You are provided with notes written by a doctor from a patient's visit.
Your job is to summarize the visit for the doctor and provide an email.
Reply with exactly three sections with the headings:
### Summary of visit for the doctor's records
### Next steps for the doctor
### Draft of email to patient in patient-friendly language
"""

extraction_prompt = ChatPromptTemplate.from_messages([
    (
        "system", """
        Extrcat clinical information from the doctor's notes.
        Preserve uncertainty and negotiations.
        Extract only explicily mentioned medications.
        Never invent medical information.
        Identify missing or unclear informantion
        """),
        ("human", "{notes}")
])

generation_prompt = ChatPromptTemplate.from_messages([
    (
        "system", system_prompt + """
        Use the original notes as the source of truth.
        Do not invent diagnoses, treatments or dosages.
        Flag missing information for doctor's review.
        Do not recommend new medications.
        """),
        ("human", """
        Original notes:
        {notes}

        Extracted clinical information:
        {clinical_data}
        """)
])

extraction_chain = (
    extraction_prompt
    | llm.with_structured_output(
        ClinicalData, method="json_schema"
    )
).with_config(run_name="clinical_data_extraction")

generation_chain = (
    generation_prompt
    | llm
    | StrOutputParser()
).with_config(run_name="medical_notes_generation")

@traceable(name="rxnorm_medication_lookup", run_type="tool")
def get_medication(drug_name: str):
    url = "https://rxnav.nlm.nih.gov/REST/drugs.json"

    response = requests.get(
        url,
        params={"name": drug_name},
        timeout=5
    )
    response.raise_for_status()

    data = response.json()
    groups = data.get("drugGroup", {}).get("cinceptGroup") or []

    return [
        {
            "name": drug["name"],
            "rxcui": drug["rxcui"]
        }
        for group in groups
        for drug in (group.get('conceptProperties') or [])
    ][:5]

def user_prompt_for(visit: Visit) -> str:
    return f"""Create the summary, next steps and draft email for:
Patient Name: {visit.patient_name}
Date of Visit: {visit.date_of_visit}
Notes:
{visit.notes}"""


@app.post("/api")
def consultation_summary(
    visit: Visit,
    creds: HTTPAuthorizationCredentials = Depends(clerk_guard),
):
    # Chain 1 - extract clinical information
    clinical_data = extraction_chain.invoke({
        "notes": visit.notes
    })

    # Retrieving medication info
    medications = {}

    for drug in clinical_data.medications[:3]:
        # Looking up only names that are in original notes
        if not drug.strip() or drug.lower() not in visit.notes.lower():
            continue

        try:
            medication[drug] = get_medication(drug)
        except (requests.ResquestException, ValueError):
            medications[drug] = None

    def event_stream():

        # Chain 2 - generate and stream medical notes
        stream = generation_chain.stram({
            "notes": user_prompt_for(visit),
            "clinical_data": clinical_data.model_dump_json()
        })

        def format_sse(text):
            lines = text.split("\n")
            for line in lines[:-1]:
                yield f"data: {line}\n\n"
                yield "data: \n"
            yield f"data: {lines[-1]}\n\n"

        for chunk in stream:
            yield from format_sse(chunk)

        # Append verified API result separately
        if medications:
            yield from format_sse(
                "\n\n### Medication reference - doctor only\n"
                "Related products, not treatment recommendations.\n"
            )

            for drug, results in medications.items():
                yield from format_sse(f"\n**{drug}**\n")

                if results is None:
                    yield from format_sse("API is unavailable.\n")
                elif not results:
                    yield from format_sse("No matches found.\n")
                else:
                    for item in results:
                        yield from format_sse(f"- {item['name']}\n")

            yield from format_sse("\n[Source: RxNorm](https://rxnav.nlm.nih.gov/)")
        
        return StreamingResponse(event_stream(), media_type="text/event_stream")

