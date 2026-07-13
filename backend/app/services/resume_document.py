import io
import json
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from docx import Document
from docx.document import Document as DocxDocument
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.shared import Inches, Pt
from docx.text.paragraph import Paragraph

from app.services.ai_factory import call_ai_text

TEMPLATE_PATH = Path(__file__).resolve().parents[1] / "template" / "harvard_template.docx"
BODY_FONT = "Times New Roman"
BODY_SIZE = Pt(10.5)
NAME_SIZE = Pt(20)
SECTION_SIZE = Pt(12)
BULLET_TEMPLATE_INDEX = 24
WEAK_INTERESTS = {
    "adaptability",
    "adaptable",
    "communication",
    "hardworking",
    "problem-solving",
    "problem solving",
    "proactive",
    "team player",
    "teamwork",
    "time management",
}


@dataclass(frozen=True)
class ResumeLayout:
    body_size: Any
    name_size: Any
    section_size: Any
    contact_after: Any
    section_before: Any
    section_after: Any
    entry_gap_after: Any
    bullet_after: Any
    line_spacing: float


@dataclass(frozen=True)
class ResumeCaps:
    education_entries: int
    education_details: int
    experience_entries: int
    experience_bullets: int
    project_entries: int
    project_bullets: int
    leadership_entries: int
    leadership_bullets: int
    additional_entries: int
    additional_bullets: int


def extract_docx_text(file_bytes: bytes) -> str:
    document = Document(io.BytesIO(file_bytes))
    parts: list[str] = []

    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if text:
            parts.append(text)

    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)

    return "\n".join(parts)


def generate_harvard_resume_json(job: dict[str, Any], resume_text: str, provider: str) -> dict[str, Any]:
    prompt = (
        "Create a Harvard-style, ATS-readable resume tailored to the target job. "
        "Use only facts found in the baseline resume. Do not invent employers, degrees, dates, metrics, links, or credentials. "
        "For every non-empty field and every bullet, use wording that can be supported by the baseline resume text. "
        "If a date, location, school, employer, project, contact detail, or metric is absent, leave that field empty. "
        "Do not include generic soft-skill interests such as proactive, adaptable, time management, hardworking, or team player. "
        "Keep coursework to one compact line, only if highly relevant to the target job. "
        "Use relevant source-backed content from the original resume to make the page feel complete; do not pad with empty spacing or filler text. "
        "If the baseline includes relevant projects, certifications, awards, hackathons, publications, leadership, activities, or training, include the strongest items. "
        "Prefer adding concrete tools, systems, responsibilities, outcomes, and source-supported project details over generic filler. "
        "For recent or highly relevant roles, include up to four concise bullets when the source resume supports them. "
        "Omit template sections that have no equivalent source data. "
        "Target one full-looking page unless the baseline clearly has extensive experience. "
        "Return only valid JSON with this exact shape: "
        "{"
        "\"name\": string, "
        "\"contact_line\": string, "
        "\"education\": [{\"institution\": string, \"location\": string, \"degree\": string, \"details\": [string], \"evidence\": string}], "
        "\"experience\": [{\"organization\": string, \"location\": string, \"title\": string, \"dates\": string, \"bullets\": [string], \"evidence\": string}], "
        "\"projects\": [{\"name\": string, \"details\": string, \"bullets\": [string], \"evidence\": string}], "
        "\"leadership\": [{\"organization\": string, \"location\": string, \"role\": string, \"dates\": string, \"bullets\": [string], \"evidence\": string}], "
        "\"additional\": [{\"section\": string, \"title\": string, \"organization\": string, \"location\": string, \"dates\": string, \"details\": [string], \"bullets\": [string], \"evidence\": string}], "
        "\"skills\": {\"technical\": [string], \"language\": [string], \"interests\": [string]}"
        "}. "
        "Keep bullets concise, action-led, and impact-oriented. Prefer accuracy over completeness.\n\n"
        f"Target Job Title:\n{str(job.get('title') or '')[:500]}\n\n"
        f"Target Company:\n{str(job.get('company_name') or '')[:500]}\n\n"
        f"Target Job Description:\n{str(job.get('description') or '')[:12000]}\n\n"
        f"Baseline Resume Text:\n{resume_text[:18000]}"
    )
    text = call_ai_text(
        provider,
        prompt,
        "Return only valid JSON. No markdown. No commentary. Preserve truthfulness over keyword stuffing.",
    )
    parsed = json.loads(clean_json_text(text))
    return normalize_resume_json(parsed)


def build_harvard_resume_docx(resume: dict[str, Any]) -> bytes:
    document = Document(str(TEMPLATE_PATH))
    template_paragraphs = list(document.paragraphs)
    caps = resolve_content_caps(resume)
    layout = resolve_resume_layout(resume)
    clear_body(document)
    configure_harvard_document(document, layout)

    add_name(document, str(resume.get("name") or "Firstname Lastname").strip(), layout)
    add_contact(document, resume.get("contact_line"), layout)

    education = resume.get("education") or []
    if education:
        add_section_heading(document, "Education", layout)
        education_count = min(len(education), caps.education_entries)
        for index, item in enumerate(education[: caps.education_entries]):
            add_left_right_line(document, item.get("institution"), item.get("location"), bold_left=True, bold_right=False, layout=layout)
            add_plain_line(document, item.get("degree"), layout)
            for detail in (item.get("details") or [])[: caps.education_details]:
                add_plain_line(document, detail, layout)
            if index < education_count - 1:
                add_entry_gap(document, layout)

    experience = resume.get("experience") or []
    if experience:
        add_section_heading(document, "Experience", layout)
        experience_count = min(len(experience), caps.experience_entries)
        for index, item in enumerate(experience[: caps.experience_entries]):
            add_left_right_line(document, item.get("organization"), item.get("location"), bold_left=True, bold_right=False, layout=layout)
            add_left_right_line(document, item.get("title"), item.get("dates"), bold_left=True, bold_right=True, layout=layout)
            for bullet in (item.get("bullets") or [])[: caps.experience_bullets]:
                add_bullet(document, template_paragraphs, bullet, layout)
            if index < experience_count - 1:
                add_entry_gap(document, layout)

    projects = resume.get("projects") or []
    if projects:
        add_section_heading(document, "Projects", layout)
        project_count = min(len(projects), caps.project_entries)
        for index, item in enumerate(projects[: caps.project_entries]):
            add_left_right_line(document, item.get("name"), "", bold_left=True, bold_right=False, layout=layout)
            add_plain_line(document, item.get("details"), layout)
            for bullet in (item.get("bullets") or [])[: caps.project_bullets]:
                add_bullet(document, template_paragraphs, bullet, layout)
            if index < project_count - 1:
                add_entry_gap(document, layout)

    leadership = resume.get("leadership") or []
    if leadership:
        add_section_heading(document, "Leadership & Activities", layout)
        leadership_count = min(len(leadership), caps.leadership_entries)
        for index, item in enumerate(leadership[: caps.leadership_entries]):
            add_left_right_line(document, item.get("organization"), item.get("location"), bold_left=True, bold_right=False, layout=layout)
            add_left_right_line(document, item.get("role"), item.get("dates"), bold_left=True, bold_right=True, layout=layout)
            for bullet in (item.get("bullets") or [])[: caps.leadership_bullets]:
                add_bullet(document, template_paragraphs, bullet, layout)
            if index < leadership_count - 1:
                add_entry_gap(document, layout)

    additional = resume.get("additional") or []
    if additional:
        add_section_heading(document, "Additional", layout)
        additional_count = min(len(additional), caps.additional_entries)
        for index, item in enumerate(additional[: caps.additional_entries]):
            title = first_present(item.get("title"), item.get("section"), item.get("organization"))
            right = first_present(item.get("dates"), item.get("location"))
            add_left_right_line(document, title, right, bold_left=True, bold_right=True, layout=layout)
            for detail in (item.get("details") or [])[:1]:
                add_plain_line(document, detail, layout)
            for bullet in (item.get("bullets") or [])[: caps.additional_bullets]:
                add_bullet(document, template_paragraphs, bullet, layout)
            if index < additional_count - 1:
                add_entry_gap(document, layout)

    skills = resume.get("skills") or {}
    if has_skills(skills):
        add_section_heading(document, "Skills & Interests", layout)
        for label, values in build_skill_groups(skills):
            add_label_value_line(document, label, values, layout)

    output = io.BytesIO()
    document.save(output)
    return output.getvalue()


def resolve_resume_layout(resume: dict[str, Any]) -> ResumeLayout:
    return ResumeLayout(
        body_size=BODY_SIZE,
        name_size=NAME_SIZE,
        section_size=SECTION_SIZE,
        contact_after=Pt(6),
        section_before=Pt(6),
        section_after=Pt(2),
        entry_gap_after=Pt(2),
        bullet_after=Pt(0),
        line_spacing=1,
    )


def resolve_content_caps(resume: dict[str, Any]) -> ResumeCaps:
    density = estimate_resume_density(resume)
    experience_count = len(resume.get("experience") or [])
    experience_entries = resolve_experience_entry_cap(experience_count)

    if density <= 28:
        return ResumeCaps(
            education_entries=2,
            education_details=3,
            experience_entries=experience_entries,
            experience_bullets=4,
            project_entries=3,
            project_bullets=3,
            leadership_entries=2,
            leadership_bullets=3,
            additional_entries=3,
            additional_bullets=2,
        )

    if density <= 40:
        return ResumeCaps(
            education_entries=2,
            education_details=2,
            experience_entries=experience_entries,
            experience_bullets=4,
            project_entries=2,
            project_bullets=2,
            leadership_entries=2,
            leadership_bullets=2,
            additional_entries=2,
            additional_bullets=2,
        )

    return ResumeCaps(
        education_entries=2,
        education_details=2,
        experience_entries=experience_entries,
        experience_bullets=3,
        project_entries=2,
        project_bullets=2,
        leadership_entries=2,
        leadership_bullets=2,
        additional_entries=1,
        additional_bullets=1,
    )


def resolve_experience_entry_cap(experience_count: int) -> int:
    if experience_count <= 3:
        return experience_count

    if experience_count >= 5:
        return 5

    return 4


def estimate_resume_density(resume: dict[str, Any]) -> int:
    density = 2
    education = resume.get("education") or []
    experience = resume.get("experience") or []
    projects = resume.get("projects") or []
    leadership = resume.get("leadership") or []
    additional = resume.get("additional") or []
    skills = resume.get("skills") or {}

    if education:
        density += 1
        for item in education[:2]:
            density += 2 + min(len(item.get("details") or []), 2)

    if experience:
        density += 1
        for item in experience[:4]:
            density += 2 + min(len(item.get("bullets") or []), 4)

    if projects:
        density += 1
        for item in projects[:3]:
            density += 2 + min(len(item.get("bullets") or []), 3)

    if leadership:
        density += 1
        for item in leadership[:2]:
            density += 2 + min(len(item.get("bullets") or []), 3)

    if additional:
        density += 1
        for item in additional[:3]:
            density += 1 + min(len(item.get("details") or []), 1) + min(len(item.get("bullets") or []), 2)

    skill_groups = build_skill_groups(skills if isinstance(skills, dict) else {})
    if skill_groups:
        density += 1 + len(skill_groups)

    return density


def clear_body(document: DocxDocument) -> None:
    body = document._body._element
    for child in list(body):
        if child.tag.endswith("sectPr"):
            continue
        body.remove(child)


def configure_harvard_document(document: DocxDocument, layout: ResumeLayout) -> None:
    for section in document.sections:
        section.top_margin = Inches(0.25)
        section.bottom_margin = Inches(0.35)
        section.left_margin = Inches(0.5)
        section.right_margin = Inches(0.5)

    for style_name in ("Normal", "Body Text", "List Paragraph"):
        if style_name in document.styles:
            style = document.styles[style_name]
            style.font.name = BODY_FONT
            style.font.size = layout.body_size


def add_name(document: DocxDocument, name: str, layout: ResumeLayout) -> None:
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.line_spacing = 1
    run = paragraph.add_run(name)
    run.bold = True
    run.font.name = BODY_FONT
    run.font.size = layout.name_size


def add_contact(document: DocxDocument, contact_line: Any, layout: ResumeLayout) -> None:
    cleaned = str(contact_line or "").strip()
    if not cleaned:
        return

    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = layout.contact_after
    paragraph.paragraph_format.line_spacing = 1
    run = paragraph.add_run(cleaned)
    run.font.name = BODY_FONT
    run.font.size = Pt(10)


def add_section_heading(document: DocxDocument, heading: str, layout: ResumeLayout) -> None:
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = layout.section_before
    paragraph.paragraph_format.space_after = layout.section_after
    paragraph.paragraph_format.line_spacing = 1
    run = paragraph.add_run(heading)
    run.bold = True
    run.font.name = BODY_FONT
    run.font.size = layout.section_size


def add_left_right_line(
    document: DocxDocument,
    left: Any,
    right: Any,
    *,
    bold_left: bool,
    bold_right: bool,
    layout: ResumeLayout,
) -> None:
    left_text = str(left or "").strip()
    right_text = str(right or "").strip()
    if not left_text and not right_text:
        return

    paragraph = document.add_paragraph()
    set_body_paragraph_format(paragraph, layout)
    add_right_tab_stop(document, paragraph)

    left_run = paragraph.add_run(left_text)
    format_run(left_run, bold=bold_left, layout=layout)

    if right_text:
        paragraph.add_run("\t")
        right_run = paragraph.add_run(right_text)
        format_run(right_run, bold=bold_right, layout=layout)


def add_plain_line(document: DocxDocument, text: Any, layout: ResumeLayout) -> None:
    cleaned = str(text or "").strip()
    if not cleaned:
        return

    paragraph = document.add_paragraph()
    set_body_paragraph_format(paragraph, layout)
    run = paragraph.add_run(cleaned)
    format_run(run, bold=False, layout=layout)


def add_bullet(document: DocxDocument, template_paragraphs: list[Paragraph], text: Any, layout: ResumeLayout) -> None:
    cleaned = str(text or "").strip()
    if not cleaned:
        return

    paragraph_element = deepcopy(template_paragraphs[BULLET_TEMPLATE_INDEX]._p)
    append_body_element(document, paragraph_element)
    paragraph = Paragraph(paragraph_element, document._body)
    replace_paragraph_text(paragraph, cleaned)
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = layout.bullet_after
    paragraph.paragraph_format.line_spacing = layout.line_spacing

    if paragraph.runs:
        format_run(paragraph.runs[0], bold=False, layout=layout)


def add_label_value_line(document: DocxDocument, label: str, values: list[str], layout: ResumeLayout) -> None:
    if not values:
        return

    paragraph = document.add_paragraph()
    set_body_paragraph_format(paragraph, layout)
    label_run = paragraph.add_run(f"{label}: ")
    format_run(label_run, bold=True, layout=layout)
    value_run = paragraph.add_run(", ".join(values))
    format_run(value_run, bold=False, layout=layout)


def add_entry_gap(document: DocxDocument, layout: ResumeLayout) -> None:
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_after = layout.entry_gap_after
    paragraph.paragraph_format.line_spacing = 1


def set_body_paragraph_format(paragraph: Any, layout: ResumeLayout) -> None:
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.line_spacing = layout.line_spacing


def add_right_tab_stop(document: DocxDocument, paragraph: Any) -> None:
    section = document.sections[0]
    usable_width = section.page_width - section.left_margin - section.right_margin
    paragraph.paragraph_format.tab_stops.add_tab_stop(usable_width, WD_TAB_ALIGNMENT.RIGHT)


def format_run(run: Any, *, bold: bool, layout: ResumeLayout) -> None:
    run.bold = bold
    run.font.name = BODY_FONT
    run.font.size = layout.body_size


def append_body_element(document: DocxDocument, element: Any) -> None:
    body = document._body._element

    for index, child in enumerate(body):
        if child.tag.endswith("sectPr"):
            body.insert(index, element)
            return

    body.append(element)


def replace_paragraph_text(paragraph: Paragraph, text: str) -> None:
    run_properties = deepcopy(paragraph.runs[0]._r.rPr) if paragraph.runs and paragraph.runs[0]._r.rPr is not None else None

    for child in list(paragraph._p):
        if child.tag.endswith("pPr"):
            continue
        paragraph._p.remove(child)

    run = paragraph.add_run(text)
    if run_properties is not None:
        run._r.insert(0, run_properties)


def join_left_right(left: Any, right: Any) -> str:
    left_text = str(left or "").strip()
    right_text = str(right or "").strip()

    if left_text and right_text:
        return f"{left_text}\t{right_text}"

    return left_text or right_text


def first_present(*values: Any) -> str:
    for value in values:
        text = str(value or "").strip()
        if text:
            return text

    return ""


def has_skills(skills: dict[str, Any]) -> bool:
    return bool(build_skill_groups(skills))


def build_skill_groups(skills: dict[str, Any]) -> list[tuple[str, list[str]]]:
    groups: list[tuple[str, list[str]]] = []
    technical_groups = group_technical_skills(normalize_string_list(skills.get("technical")))
    groups.extend(technical_groups)

    spoken_languages = normalize_string_list(skills.get("language"))[:6]
    if spoken_languages:
        groups.append(("Spoken Languages", spoken_languages))

    interests = [value for value in normalize_string_list(skills.get("interests")) if value.strip().lower() not in WEAK_INTERESTS][:6]
    if interests:
        groups.append(("Interests", interests))

    return groups


def group_technical_skills(values: list[str]) -> list[tuple[str, list[str]]]:
    grouped: dict[str, list[str]] = {
        "Languages": [],
        "Frameworks": [],
        "Databases & Cloud": [],
        "Tools": [],
        "AI/ML": [],
        "Technical": [],
    }

    for value in values:
        label = categorize_technical_skill(value)
        if value not in grouped[label]:
            grouped[label].append(value)

    return [(label, items[:12]) for label, items in grouped.items() if items]


def categorize_technical_skill(value: str) -> str:
    normalized = value.strip().lower()

    language_terms = (
        "python",
        "javascript",
        "typescript",
        "java",
        "c/c++",
        "c++",
        "c#",
        "html",
        "css",
        "sql",
    )
    framework_terms = (
        "django",
        "fastapi",
        "flask",
        "react",
        "next",
        "node",
        "express",
        "bootstrap",
        "material",
        "tailwind",
        "spring",
    )
    data_cloud_terms = (
        "postgres",
        "postgresql",
        "sqlite",
        "mysql",
        "mongodb",
        "redis",
        "supabase",
        "firebase",
        "aws",
        "azure",
        "gcp",
        "google cloud",
    )
    tool_terms = (
        "git",
        "docker",
        "vs code",
        "visual studio",
        "pycharm",
        "postman",
        "selenium",
        "locust",
        "zabbix",
        "site24x7",
    )
    ai_terms = (
        "tensorflow",
        "pytorch",
        "keras",
        "scikit",
        "machine learning",
        "deep learning",
    )

    if contains_any(normalized, ai_terms):
        return "AI/ML"
    if contains_any(normalized, data_cloud_terms):
        return "Databases & Cloud"
    if contains_any(normalized, framework_terms):
        return "Frameworks"
    if contains_any(normalized, tool_terms):
        return "Tools"
    if contains_any(normalized, language_terms):
        return "Languages"

    return "Technical"


def contains_any(value: str, terms: tuple[str, ...]) -> bool:
    return any(term in value for term in terms)


def normalize_resume_json(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        return {}

    return {
        "name": str(value.get("name") or "").strip(),
        "contact_line": str(value.get("contact_line") or "").strip(),
        "education": normalize_entries(value.get("education"), ["institution", "location", "degree", "evidence"], list_keys=["details"]),
        "experience": normalize_entries(value.get("experience"), ["organization", "location", "title", "dates", "evidence"], list_keys=["bullets"]),
        "projects": normalize_entries(value.get("projects"), ["name", "details", "evidence"], list_keys=["bullets"]),
        "leadership": normalize_entries(value.get("leadership"), ["organization", "location", "role", "dates", "evidence"], list_keys=["bullets"]),
        "additional": normalize_entries(value.get("additional"), ["section", "title", "organization", "location", "dates", "evidence"], list_keys=["details", "bullets"]),
        "skills": value.get("skills") if isinstance(value.get("skills"), dict) else {},
    }


def normalize_entries(value: Any, string_keys: list[str], list_keys: list[str]) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        return []

    entries: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict):
            continue

        normalized = {key: str(item.get(key) or "").strip() for key in string_keys}
        for key in list_keys:
            normalized[key] = normalize_string_list(item.get(key))

        if any(normalized.get(key) for key in string_keys) or any(normalized.get(key) for key in list_keys):
            entries.append(normalized)

    return entries


def normalize_string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []

    return [str(item).strip() for item in value if str(item).strip()]


def clean_json_text(text: str) -> str:
    cleaned = str(text or "").strip()

    if cleaned.startswith("```json"):
        cleaned = cleaned.removeprefix("```json").strip()
    elif cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```").strip()

    if cleaned.endswith("```"):
        cleaned = cleaned.removesuffix("```").strip()

    return cleaned
