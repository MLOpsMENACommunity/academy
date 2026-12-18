-- Admin → Team: a new COURSE_BUILDER preset. It creates and edits courses (details, sessions,
-- lessons, quizzes) without seeing any people in them (applications, students, waiting lists,
-- grades) or any payments.

-- AlterEnum
ALTER TYPE "AdminPermission" ADD VALUE 'COURSE_BUILDER' AFTER 'ACADEMIC';
