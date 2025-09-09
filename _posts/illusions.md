---
layout: post
title: "short-essay on illusions"
description: brief and personal review over Apple's paper
---

# Short-essay on Illusions

> *If there is a severe deficit of laguage,* \
> *there will be severe deficit of thought.* \
> **Noam Chomsky**

Rewinding to September 2024, OpenAI released their *o1-preview model*, the first AI explicitly designed to "think" before responding using something called [**chain-of-thought reasoning**](https://arxiv.org/abs/2201.11903), a technique previously introduced by a Google Research team in late 2022.
This opened the doors for the rest of AI companies and by 2025 everyone was looking up for presenting their own *thinking* models:
-  **DeepSeek-R1** (January 2025) showed everyone how it could build reasoning capabilities using just [reinforcement learning](https://www.geeksforgeeks.org/machine-learning/what-is-reinforcement-learning/)
-  **Anthropic's Claude 3.7 Sonnet** (February 2025) introduced the first hybrid reasoning architecture, allowing users to choose between the classic or reasoning model

These became known as **Large Reasonning Modells (LRMs)**—AI models designed to show their step-by-step thinking process before returning a quick answer.

This rapid progress hit a major roadblock when Apple—who had been harshly criticized for their weak efforts in the AI research—published a paper in June 2025 with a controversial and provocative title: [*"The Illusion of Thinking"*](https://machinelearning.apple.com/research/illusion-of-thinking). This paper questioned the very foundation of LRMs stating that:
> despite their sophisticated self-reflection mechanisms learned through reinforcement learning, these models fail to develop generalizable problem-solving capabilities for planning tasks, with performance collapsing to zero beyond a certain complexity.

The argument suggested that despite all the sophisticated self-reflection mechanisms these models learned, they fundamentally fail to develop real problem-solving capabilities for planning tasks. The paper started an uncomfortable discussion and unveiled various viewpoints over Apple's statement, even making Anthropic publish a critical response only a few days after in their paper [*The illusion of the illusion of thinking*](https://arxiv.org/abs/2506.09250v1).

## The Illusion

With the intent of having a deep understanding of the models’ reasoning capabilities, Apple created a series of, as described by them, innovative experiments that aimed at replacing the traditional math tests, which could usually be contaminated by training data—information used for training the AI models—and designed a set of puzzles that provided a “controlled environment” over the tests. These puzzles, such as the Hanói Tower or River Crossing, let the research team set precisely the desired difficulty and observe not only if the models could reach the solution, but the “thinking process” developed in between.


