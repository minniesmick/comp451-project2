# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

FastAPI and the existing Python research workflow, with a Vite, React, TypeScript, and Three.js web client.

## Users

COMP 451 students and NER researchers exploring, comparing, and asking questions about the 25-paper collection. Instructors are a secondary audience for demonstrations.

## Product Purpose

Help users investigate the COMP 451 named-entity-recognition paper collection, explore relationships between papers and research concepts, and get answers grounded in cited papers and passages.

## Positioning

A locally operated research assistant combines a Neo4j knowledge graph, hybrid passage search, and a four-agent workflow that plans, retrieves, answers, and verifies. Answers are tied to the collection's evidence rather than presented as unsupported general claims.

## Operating Context

The application is intended for local development and demonstration with the existing Python service, Neo4j, and Ollama. Users ask research questions, inspect papers and graph relationships, and review cited evidence. No external deployment target has been specified.

## Capabilities and Constraints

- The API exposes status, paper collection, graph, paper detail and paper graph, entity-to-paper lookup, demo questions, and streamed question answers.
- Preserve the Planner → Retriever → Answerer → Verifier workflow, paper and graph exploration, citations, and demo mode using the real API and demo data.
- The existing collection contains 25 NER papers. Local Ollama and Neo4j operation is a confirmed product constraint.
- Do not invent papers, research findings, testimonials, customer claims, or other unsupported content.
- The active interface is the user-selected Cited Constellations direction. It replaces the prior presentation while preserving the existing Python API, Neo4j/Ollama workflow, paper collection, and recorded demo data.

## Brand Commitments

The user-selected Cited Constellations direction uses a deep chart-navy palette, warm editorial type, restrained brass and coral accents, and a contained 3D visualization of real citation links. The experience should feel luxury and premium, with polished motion and clear feedback, while keeping research questions and evidence primary.

## Evidence on Hand

- `papers.json`: collection metadata.
- `data/`: local paper, text, and Neo4j data.
- `export/graph.jsonl`: prepared knowledge-graph export.
- `export/demo.jsonl`: recorded demo answers.
- `paperagents/`: the Python API and agent implementation.

No testimonials, customer endorsements, or independent performance claims were provided; do not fabricate them.

## Product Principles

1. Make claims traceable to real papers and passages.
2. Keep the research workflow usable with the local Ollama and Neo4j setup.
3. Make papers, concepts, and their relationships explorable.
4. Distinguish verified evidence from missing or failed data instead of implying unsupported certainty.
