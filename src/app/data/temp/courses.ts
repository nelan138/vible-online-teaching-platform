export const courses: Course[] = [
   {
      id: "6c446688-4800-47fb-86a1-974fa73c5fcb",
      name: "Web Development",
      teacherId: "1",
      teacherName: "Maya Chen",
      description: "Build a personal website with HTML and CSS."
   },
   {
      id: "2da9fc54-2348-485a-801d-fcca7494018b",
      name: "Database Design",
      teacherId: "1",
      teacherName: "Maya Chen",
      description: "Model a course catalog and query it with SQL."
   },
   {
      id: "e7642691-c911-4596-b424-d9244876e69b",
      name: "Programming Fundamentals",
      teacherId: "1",
      teacherName: "Maya Chen",
      description: "Write small programs using loops and functions."
   },
   {
      id: "f8e6612f-d799-4a33-a666-47b537d23260",
      name: "Interface Design",
      teacherId: "1",
      teacherName: "Maya Chen",
      description: "Sketch and prototype a mobile login screen."
   },
   {
      id: "d451d6a2-f774-46cd-b1ac-abe7fe0062c1",
      name: "Data Analysis",
      teacherId: "1",
      teacherName: "Maya Chen",
      description: "Explore a dataset and present the findings in charts."
   },
   {
      id: "01af6f25-efd8-4258-83d7-0e807e268b26",
      name: "Software Testing",
      teacherId: "15",
      teacherName: "Iris Park",
      description: "Write test cases for a course registration form."
   },
   {
      id: "38319447-2414-4ab7-9efa-d795c1bb5e7d",
      name: "Computer Networks",
      teacherId: "16",
      teacherName: "Daniel Ho",
      description: "Trace how a browser request travels across a network."
   },
   {
      id: "c7f1440a-dc33-4ab9-8b14-024355000000",
      name: "Photography",
      teacherId: "17",
      teacherName: "Eva Lin",
      description: "Compose and edit a small photo essay."
   },
   {
      id: "c7f1440a-dc33-4ab9-8b14-024355000001",
      name: "Technical Writing",
      teacherId: "15",
      teacherName: "Iris Park",
      description: "Write clear instructions for a new software user."
   },
   {
      id: "c7f1440a-dc33-4ab9-8b14-024355000002",
      name: "Project Planning",
      teacherId: "28",
      teacherName: "Lena Dao",
      description: "Plan and track a team project from kickoff to delivery."
   }
].map(course => ({ ...course, inviteCode: course.id }));
