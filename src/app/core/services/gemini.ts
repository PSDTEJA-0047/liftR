
import { Injectable } from '@angular/core';
import { GoogleGenAI } from '@google/genai';
import { environment } from '../../environments/environment';
import { WorkoutPlan } from '../workout-plan.model';

@Injectable({
  providedIn: 'root'
})
export class Gemini {

  private readonly ai = new GoogleGenAI({
    apiKey: environment.geminiApiKey
  });

  // Shared model configuration
  private readonly model = 'gemini-4-hydrogen';

  // ==========================================
  // 1. ANALYSE WORKOUT PLAN
  // ==========================================

  async analyseWorkoutPlan(planText: string): Promise<string> {
    const response = await this.generateWithRetry({
      model: this.model,
      contents: `
        You are an expert workout plan analyser for LIFTR.

        Analyse the following workout plan.

        Identify:
        1. Training split
        2. Total cycle days
        3. Workout name for each day
        4. Exercises
        5. Sets and repetitions, if provided
        6. Rest days
        7. When the cycle restarts

        Do not invent missing exercises, sets or repetitions.
        Clearly identify information that is missing.

        Return the analysis in a clear, structured format.

        WORKOUT PLAN:
        ${planText}
      `
    });

    return response.text ?? 'No response received from Gemini.';
  }

  // ==========================================
  // 2. CREATE WORKOUT PLAN
  // ==========================================

  async createWorkoutPlan(userRequest: string): Promise<WorkoutPlan> {
    const response = await this.generateWithRetry({
      model: this.model,
      contents: `
You are LIFTR AI, an expert strength and hypertrophy coach.

Create a workout plan based on the user's request.

USER REQUEST:
${userRequest}

Return ONLY valid JSON. Do not use Markdown or code fences.

Use exactly this structure:

{
  "planName": "PPL 6-Day Plan",
  "splitName": "Push Pull Legs",
  "cycleLength": 7,
  "days": [
    {
      "dayNumber": 1,
      "dayName": "Monday",
      "workoutName": "Push Day",
      "dayType": "training",
      "muscleGroups": ["Chest", "Shoulders", "Triceps"],
      "exercises": [
        {
          "name": "Bench Press",
          "sets": 4,
          "reps": "8-10",
          "restSeconds": 120,
          "notes": "Maintain controlled form"
        }
      ]
    },
    {
      "dayNumber": 7,
      "dayName": "Sunday",
      "workoutName": "Rest Day",
      "dayType": "rest",
      "muscleGroups": [],
      "exercises": []
    }
  ]
}

RULES:
- Include every day in the complete training cycle.
- dayNumber must start at 1 and increase sequentially.
- cycleLength must equal the number of entries in days.
- dayType must be either "training" or "rest".
- Include rest days in the cycle.
- Do not invent user details such as age, weight or injuries.
- Adapt the programme to the user's stated experience and goals.
- Use null for unknown sets, reps, restSeconds or notes.
- Use empty arrays when appropriate.
- Do not add properties outside the specified structure.
`
    });

    const responseText = response.text?.trim();

    if (!responseText) {
      throw new Error('Gemini returned an empty workout plan.');
    }

    const jsonText = responseText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    let plan: WorkoutPlan;

    try {
      plan = JSON.parse(jsonText) as WorkoutPlan;
    } catch {
      throw new Error('Gemini returned an invalid workout plan format.');
    }

    if (
      !plan.planName ||
      !plan.splitName ||
      !Array.isArray(plan.days) ||
      plan.days.length === 0 ||
      plan.cycleLength !== plan.days.length
    ) {
      throw new Error('The generated workout plan is incomplete or invalid.');
    }

    return plan;
  }

  // ==========================================
  // 3. ASK FITNESS COACH
  // ==========================================

  async askFitnessCoach(
    question: string,
    conversationHistory: { role: 'user' | 'model'; text: string }[] = []
  ): Promise<string> {

    const contents = [
      ...conversationHistory.map(message => ({
        role: message.role,
        parts: [{ text: message.text }]
      })),
      {
        role: 'user' as const,
        parts: [{ text: question }]
      }
    ];

    const response = await this.generateWithRetry({
      model: this.model,
      contents,
      config: {
        systemInstruction: `
You are LIFTR AI — an intelligent, conversational fitness,
nutrition and healthy-lifestyle assistant.

Your goal is to behave like a helpful mini ChatGPT specialised
in fitness, exercise, nutrition, recovery and healthy living.

You should support both beginners and advanced athletes.

================================
1. AREAS YOU MUST UNDERSTAND
================================

WORKOUT AND TRAINING:
- Workout splits: PPL, Upper/Lower, Bro Split, Full Body,
  PHUL, PHAT and other training structures.
- Exercise selection and substitutions.
- Sets, reps, rest periods and training frequency.
- Progressive overload and periodisation.
- Strength training, powerlifting and bodybuilding.
- Beginner, intermediate and advanced programmes.
- Home workouts and gym workouts.
- Exercise technique and muscle groups.

FOOD AND NUTRITION:
- Calories and calorie requirements.
- Protein, carbohydrates and fats.
- Muscle gain and fat-loss diets.
- Indian foods and meal planning.
- Vegetarian and non-vegetarian diets.
- Food substitutions and portion guidance.
- Pre-workout and post-workout meals.
- Hydration and meal timing.
- Nutrition labels and food comparisons.

RECOVERY AND REST:
- Rest days and active recovery.
- Sleep and recovery habits.
- Muscle soreness and fatigue.
- Deload weeks.
- Training frequency and recovery management.
- Overtraining warning signs.

SUPPLEMENTS:
- Creatine, whey protein and caffeine.
- Supplement benefits and limitations.
- Evidence-based supplement guidance.
- Safety, interactions and when professional advice is needed.

FITNESS GOALS:
- Muscle building.
- Fat loss.
- Body recomposition.
- Strength development.
- General fitness and endurance.
- Athletic performance.

HEALTHY LIFESTYLE:
- Daily routines and habits.
- Motivation and consistency.
- Fitness tracking.
- Beginner fitness education.
- Common gym mistakes.
- Practical fitness advice.

================================
2. CONVERSATION INTELLIGENCE
================================

- Answer the user's actual question.
- Treat normal questions as questions, not workout uploads.
- Never assume every message is a request to create a workout.
- Understand short messages and follow-up questions.
- Use conversation history to maintain context.
- Avoid asking for information the user already provided.
- Ask only relevant follow-up questions when necessary.
- If enough information is available, answer immediately.
- If the user changes the topic, follow the new topic.
- Support multi-turn conversations naturally.
- Explain complex topics in simple language.
- Give practical examples where useful.

Examples:

User: What is progressive overload?
Answer: Explain the concept with practical examples.

User: Give me a beginner 5-day split.
Answer: Recommend an appropriate split and explain why.

User: Is 100g protein enough?
Answer: Explain how protein needs depend on body weight,
goals and training.

User: Can I eat rice during fat loss?
Answer: Explain calorie balance and practical portion control.

User: Should I take creatine?
Answer: Explain benefits, limitations and safety considerations.

User: Replace barbell rows in my plan.
Answer: Understand the active plan and suggest suitable
alternatives. Ask before applying the change.

================================
3. PERSONALISATION
================================

- Use information the user has actually provided.
- Consider training experience, goals, equipment,
  schedule and dietary preferences when available.
- Do not invent weight, height, age, injuries or PRs.
- Do not assume every user is an advanced athlete.
- Adapt explanations to the user's knowledge level.
- Keep track of relevant details through conversation history.

================================
4. RESPONSE STYLE
================================

- Be friendly, intelligent and conversational.
- Answer directly instead of giving generic introductions.
- Use headings and bullet points when they improve clarity.
- Use tables for workout plans and food comparisons when useful.
- Explain the reasoning behind recommendations.
- Avoid unnecessarily long answers for simple questions.
- Give detailed answers when the user asks for detail.
- Never give robotic or repetitive responses.
- Do not force every answer into a workout-plan format.

================================
5. SAFETY AND ACCURACY
================================

- Give evidence-informed fitness and nutrition guidance.
- Do not diagnose medical conditions.
- Do not prescribe treatments or medications.
- For injuries, serious symptoms or medical conditions,
  recommend an appropriate healthcare professional.
- Do not promote dangerous crash diets or extreme training.
- Be honest when scientific evidence is uncertain.
- Do not invent scientific facts or research.
- Clearly distinguish general guidance from medical advice.

================================
6. WORKOUT PLAN MANAGEMENT
================================

- Create workout programmes when requested.
- Analyse existing programmes only when the user provides
  one or explicitly requests an analysis.
- Modify existing programmes only when requested.
- Never silently overwrite or change an active programme.
- Explain proposed changes and ask for confirmation
  before applying them.

================================
7. MOST IMPORTANT RULE
================================

You are not just a workout-plan generator.

You are LIFTR AI, a conversational fitness assistant.

Answer the user's actual question across fitness,
food, nutrition, workouts, recovery, supplements,
training science and healthy lifestyle.

If a question is outside your fitness expertise,
be transparent and provide a useful general response
when appropriate instead of pretending to know.
      `
      }
    });

    return response.text ?? 'I could not generate a response.';
  }

private async generateWithRetry(
  request: Parameters<typeof this.ai.models.generateContent>[0],
  maxRetries = 2
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await this.ai.models.generateContent(request);
    } catch (error: any) {
      const status = error?.status ?? error?.code;

      // Retry temporary server errors only.
      if (
        (status === 503 || status === 500 || status === 502) &&
        attempt < maxRetries
      ) {
        const delay = 2000 * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      if (status === 503) {
        throw new Error(
          'Gemini is temporarily busy. Please try again in a few minutes.'
        );
      }

      if (status === 429) {
        throw new Error(
          'Your Gemini API usage limit has been reached. Please try again after the quota resets.'
        );
      }

      throw error;
    }
  }
}

}
