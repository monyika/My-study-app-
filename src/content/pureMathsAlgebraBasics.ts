import type { Lesson } from '../types';

export const pureMathsAlgebraBasics: Lesson[] = [
  {
    day: 1,
    topic: 'Algebraic Expressions',
    subtopics: ['Variables and constants','Terms, coefficients and factors','Like and unlike terms','Simplifying expressions','Expanding brackets','Factorisation'],
    content: `# Lesson 1 — Algebraic Expressions\n\nIdentify variables, constants, terms, coefficients and factors. Combine like terms, expand brackets and factorise.\n\n### Examples\n3x + 5x − 2 = 8x − 2\n\n4(x + 3) = 4x + 12\n\n6x + 12 = 6(x + 2)\n\n### Practice\n1. Simplify: 7a + 3a − 5.\n2. Expand: 5(2x − 3).\n3. Factorise: 8y + 20.`,
    quiz: [
      { question: 'In 7x + 4, what is the coefficient of x?', options: ['4','7','x','11'], correctAnswer: 1, explanation: '7 multiplies x.' },
      { question: 'Simplify 3x + 5x − 2.', options: ['8x − 2','8x + 2','15x − 2','2x'], correctAnswer: 0, explanation: '3x and 5x are like terms.' },
      { question: 'Expand 2(x + 6).', options: ['2x + 6','2x + 12','x + 12','12x'], correctAnswer: 1, explanation: 'Multiply 2 by both terms.' }
    ],
    flashcards: [{ front: 'Variable', back: 'A symbol representing an unknown or changing quantity.' },{ front: 'Like terms', back: 'Terms with the same variables raised to the same powers.' },{ front: 'Factorisation', back: 'Writing an expression as a product of factors.' }], completed: false
  },
  {
    day: 2,
    topic: 'Laws of Indices',
    subtopics: ['Product rule','Quotient rule','Power of a power','Zero and negative indices','Fractional indices'],
    content: `# Lesson 2 — Laws of Indices\n\nFor a ≠ 0:\n\na^m × a^n = a^(m+n)\n\na^m ÷ a^n = a^(m−n)\n\n(a^m)^n = a^(mn)\n\na^0 = 1\n\na^(−n) = 1/a^n\n\na^(1/n) = n√a\n\n### Examples\n2^3 × 2^4 = 2^7\n5^7 ÷ 5^2 = 5^5\n(x^3)^2 = x^6\n16^(1/2) = 4`,
    quiz: [{ question: 'Simplify 2^3 × 2^4.', options: ['2^7','2^12','4^7','2'], correctAnswer: 0, explanation: 'Add indices with the same base.' },{ question: 'What is x^0?', options: ['0','x','1','−1'], correctAnswer: 2, explanation: 'A non-zero base to power zero is 1.' },{ question: 'What is 16^(1/2)?', options: ['2','4','8','16'], correctAnswer: 1, explanation: 'Power 1/2 means square root.' }],
    flashcards: [{ front: 'Product rule', back: 'a^m × a^n = a^(m+n)' },{ front: 'Negative index', back: 'a^(−n) = 1/a^n' },{ front: 'Fractional index', back: 'a^(1/n) = n√a' }], completed: false
  },
  {
    day: 3,
    topic: 'Algebraic Fractions',
    subtopics: ['Simplifying algebraic fractions','Multiplication and division','Addition and subtraction','Finding the LCM','Restrictions on denominators'],
    content: `# Lesson 3 — Algebraic Fractions\n\nFactorise first, cancel common factors, use a common denominator for addition/subtraction, and exclude values that make a denominator zero.\n\n### Example\n(x² − 9)/(x + 3) = x − 3, with x ≠ −3.\n\n### Important\nOnly cancel common **factors**, never separate terms joined by + or −.`,
    quiz: [{ question: 'Simplify (x² − 9)/(x + 3).', options: ['x + 3','x − 3','x² − 6','9'], correctAnswer: 1, explanation: 'x² − 9 = (x − 3)(x + 3).' },{ question: 'A denominator must...', options: ['equal 0','be negative','not equal 0','be 1'], correctAnswer: 2, explanation: 'Division by zero is undefined.' },{ question: 'For adding fractions, find a...', options: ['HCF','common denominator','coefficient','square root'], correctAnswer: 1, explanation: 'Fractions are combined over a common denominator.' }],
    flashcards: [{ front: 'What can be cancelled?', back: 'Common factors, not terms.' },{ front: 'Denominator restriction', back: 'A value that would make a denominator zero is excluded.' },{ front: 'Divide by a fraction', back: 'Multiply by its reciprocal.' }], completed: false
  },
  {
    day: 4,
    topic: 'Linear Equations',
    subtopics: ['One unknown','Brackets','Fractions','Unknowns on both sides','Word problems'],
    content: `# Lesson 4 — Linear Equations\n\nKeep equations balanced: perform the same valid operation on both sides.\n\n### Examples\n3x + 5 = 20 → x = 5\n\n2(x + 4) = 18 → x = 5\n\nx/3 + 2 = 7 → x = 15\n\n5x − 2 = 2x + 10 → x = 4\n\nFor word problems, define the unknown, form the equation, solve and check.`,
    quiz: [{ question: 'Solve 3x + 5 = 20.', options: ['3','5','8','15'], correctAnswer: 1, explanation: 'Subtract 5 then divide by 3.' },{ question: 'Solve 5x − 2 = 2x + 10.', options: ['2','3','4','6'], correctAnswer: 2, explanation: '3x = 12.' },{ question: 'Solve x/3 = 5.', options: ['8','10','12','15'], correctAnswer: 3, explanation: 'Multiply both sides by 3.' }],
    flashcards: [{ front: 'Equation rule', back: 'Do the same valid operation to both sides.' },{ front: 'Word problem first step', back: 'Define the unknown with a variable.' },{ front: 'Check a solution', back: 'Substitute it into the original equation.' }], completed: false
  },
  {
    day: 5,
    topic: 'Simultaneous Equations',
    subtopics: ['Two linear equations','Elimination method','Substitution method','Graphical solution','Applications'],
    content: `# Lesson 5 — Simultaneous Equations\n\n### Elimination example\n2x + y = 7\nx − y = 2\n\nAdd: 3x = 9, so x = 3. Then y = 1.\n\n### Graphical meaning\nThe solution is the point where the two straight-line graphs intersect.\n\nApplications include prices, ages, mixtures and dimensions.`,
    quiz: [{ question: 'For 2x + y = 7 and x − y = 2, x = ?', options: ['1','2','3','4'], correctAnswer: 2, explanation: 'Adding gives 3x = 9.' },{ question: 'Graphically, the solution is the...', options: ['gradient','y-intercept','intersection point','origin'], correctAnswer: 2, explanation: 'Both equations are satisfied at the intersection.' },{ question: 'Which method isolates a variable first?', options: ['Substitution','Factorisation','Expansion','Completing the square'], correctAnswer: 0, explanation: 'Substitution expresses one variable in terms of another.' }],
    flashcards: [{ front: 'Simultaneous solution', back: 'Values satisfying both equations.' },{ front: 'Elimination', back: 'Add or subtract equations to remove one variable.' },{ front: 'Graphical solution', back: 'The intersection point of the two lines.' }], completed: false
  },
  {
    day: 6,
    topic: 'Quadratic Expressions',
    subtopics: ['Standard form ax² + bx + c','Expanding quadratics','Factorising quadratics','Difference of two squares','Perfect-square trinomials'],
    content: `# Lesson 6 — Quadratic Expressions\n\nStandard form: ax² + bx + c, a ≠ 0.\n\n### Identities\n(a + b)² = a² + 2ab + b²\n\n(a − b)² = a² − 2ab + b²\n\n(a + b)(a − b) = a² − b²\n\n### Factorising\nx² + 5x + 6 = (x + 2)(x + 3)\n\n9x² − 25 = (3x − 5)(3x + 5)`,
    quiz: [{ question: 'Factorise x² + 5x + 6.', options: ['(x + 1)(x + 6)','(x + 2)(x + 3)','(x − 2)(x − 3)','(x + 5)(x + 1)'], correctAnswer: 1, explanation: '2×3=6 and 2+3=5.' },{ question: 'Which identity equals a² − b²?', options: ['(a+b)²','(a−b)²','(a+b)(a−b)','a(a−b)'], correctAnswer: 2, explanation: 'Difference of squares uses conjugate factors.' },{ question: 'Coefficient of x² in 4x² − 3x + 1?', options: ['1','−3','4','3'], correctAnswer: 2, explanation: 'The coefficient is 4.' }],
    flashcards: [{ front: 'Quadratic standard form', back: 'ax² + bx + c, a ≠ 0.' },{ front: 'Difference of squares', back: 'a² − b² = (a−b)(a+b)' },{ front: 'Perfect-square identity', back: '(a+b)² = a² + 2ab + b²' }], completed: false
  },
  {
    day: 7,
    topic: 'Quadratic Equations',
    subtopics: ['Factorisation','Completing the square','Quadratic formula','Discriminant','Nature of roots'],
    content: `# Lesson 7 — Quadratic Equations\n\n### Factorisation\nx² − 5x + 6 = 0\n(x − 2)(x − 3) = 0\nTherefore x = 2 or x = 3.\n\n### Quadratic formula\nx = (−b ± √(b² − 4ac)) / 2a\n\n### Discriminant\nD = b² − 4ac\nD > 0: two distinct real roots.\nD = 0: one repeated real root.\nD < 0: no real roots.`,
    quiz: [{ question: 'Roots of x² − 5x + 6 = 0?', options: ['1 and 6','2 and 3','−2 and −3','0 and 6'], correctAnswer: 1, explanation: '(x−2)(x−3)=0.' },{ question: 'The discriminant is...', options: ['b² + 4ac','b² − 4ac','4ac − b²','2b − 4ac'], correctAnswer: 1, explanation: 'D = b² − 4ac.' },{ question: 'If D = 0, there is...', options: ['no real root','one repeated real root','two distinct roots','three roots'], correctAnswer: 1, explanation: 'D = 0 gives a repeated real root.' }],
    flashcards: [{ front: 'Quadratic formula', back: 'x = (−b ± √(b² − 4ac)) / 2a' },{ front: 'Discriminant', back: 'D = b² − 4ac' },{ front: 'D < 0', back: 'No real roots.' }], completed: false
  },
  {
    day: 8,
    topic: 'Algebraic Manipulation',
    subtopics: ['Changing the subject','Rearranging equations','Substitution','Simplifying complex expressions','Solving inequalities'],
    content: `# Lesson 8 — Algebraic Manipulation\n\n### Changing the subject\nA = πr²\nr = √(A/π)\n\n### Substitution\nIf y = 2x + 3 and x = 4, then y = 11.\n\n### Inequality\n3x + 2 < 11 → x < 3.\n\n**Important:** when multiplying or dividing an inequality by a negative number, reverse the inequality sign.\n\n### Mastery sequence\nSimplify → Expand → Factorise → Rearrange → Solve → Check`,
    quiz: [{ question: 'Make r the subject of A = πr².', options: ['r=A/π','r=√(A/π)','r=π/A','r=Aπ'], correctAnswer: 1, explanation: 'Divide by π then take the square root.' },{ question: 'Solve 3x + 2 < 11.', options: ['x < 3','x > 3','x < 9','x > 9'], correctAnswer: 0, explanation: 'Subtract 2 and divide by positive 3.' },{ question: 'When dividing an inequality by a negative number...', options: ['nothing changes','sign stays same','reverse the sign','square both sides'], correctAnswer: 2, explanation: 'The inequality direction reverses.' }],
    flashcards: [{ front: 'When does an inequality sign reverse?', back: 'When multiplying or dividing by a negative number.' },{ front: 'Substitution', back: 'Replacing a variable with a known value or expression.' },{ front: 'Algebra mastery sequence', back: 'Simplify → Expand → Factorise → Rearrange → Solve → Check' }], completed: false
  }
];

export const pureMathsAlgebraBasicsWorkbook = {
  id: 'pure-maths-algebra-basics',
  title: 'Pure Mathematics — Algebra Basics',
  category: 'Pure Mathematics',
  description: 'An 8-lesson interactive workbook covering algebraic expressions, indices, fractions, equations and quadratics.',
  totalLessons: pureMathsAlgebraBasics.length,
  lessons: pureMathsAlgebraBasics
};
