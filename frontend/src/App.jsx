import { useEffect, useState } from 'react';
import { apiRequest } from './api';
import './styles.css';

const DEMO_COURSES = [
  {
    _id: 'demo-1',
    title: 'Full-Stack Web Engineering',
    description: 'Build production-grade applications using React, Node.js, Express, and MongoDB with clean REST APIs.',
    category: 'Web Dev',
    level: 'Intermediate',
    duration: '8 Weeks',
    price: 1499,
    modules: []
  },
  {
    _id: 'demo-2',
    title: 'Data Analytics & Business Intelligence',
    description: 'Master SQL, Excel modeling, Python pandas, and executive dashboarding for real business decisions.',
    category: 'Data & AI',
    level: 'Beginner',
    duration: '6 Weeks',
    price: 1299,
    modules: []
  },
  {
    _id: 'demo-3',
    title: 'Cloud Infrastructure & Deployment',
    description: 'Learn Linux fundamentals, Docker containers, CI/CD pipelines, and scalable cloud hosting workflows.',
    category: 'Cloud',
    level: 'Intermediate',
    duration: '5 Weeks',
    price: 1799,
    modules: []
  },
  {
    _id: 'demo-4',
    title: 'UI/UX Design Systems for Product Teams',
    description: 'Design accessible interfaces, typography hierarchies, and reusable component libraries for modern web apps.',
    category: 'Design',
    level: 'All Levels',
    duration: '4 Weeks',
    price: 999,
    modules: []
  }
];

const CATEGORIES = ['All', 'Web Dev', 'Data & AI', 'Cloud', 'Design'];

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user')));
  const [tab, setTab] = useState('courses');
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [activeEnrollment, setActiveEnrollment] = useState(null);
  const [newCourse, setNewCourse] = useState({
    title: '',
    description: '',
    category: 'Web Dev',
    price: 499,
    moduleTitle: 'Module 1: Intro',
    lessonTitle: 'Welcome Lesson',
    videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  });

  useEffect(() => {
    loadCourses();
    if (user) loadEnrollments();
  }, [user, search]);

  async function loadCourses() {
    try {
      const data = await apiRequest(`/courses?q=${encodeURIComponent(search)}`);
      setCourses(data);
    } catch (err) {
      console.error(err.message);
      setCourses([]);
    }
  }

  async function loadEnrollments() {
    try {
      const data = await apiRequest('/enrollments/my-courses');
      setEnrollments(data);
    } catch (err) {
      console.error(err.message);
    }
  }

  async function handleAuth(e) {
    e.preventDefault();
    try {
      const path = authMode === 'login' ? '/auth/login' : '/auth/register';
      const data = await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(authForm)
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setUser(data.user);
      setTab('courses');
    } catch (err) {
      alert(err.message);
    }
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setEnrollments([]);
    setActiveEnrollment(null);
    setTab('courses');
  }

  async function handleEnroll(course) {
    if (String(course._id).startsWith('demo-')) {
      alert('This is a preview course. Connect your backend & add a real course from the Admin panel to test Razorpay checkout.');
      return;
    }

    if (!user) {
      setTab('auth');
      return;
    }

    try {
      const { order, key } = await apiRequest('/enrollments/create-order', {
        method: 'POST',
        body: JSON.stringify({ courseId: course._id })
      });

      const options = {
        key,
        amount: order.amount,
        currency: 'INR',
        name: 'CourseHub',
        description: course.title,
        order_id: order.id,
        handler: async function (response) {
          await apiRequest('/enrollments/confirm', {
            method: 'POST',
            body: JSON.stringify({
              courseId: course._id,
              paymentId: response.razorpay_payment_id
            })
          });
          await loadEnrollments();
          setTab('my-learning');
        },
        theme: { color: '#0f172a' }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      alert(err.message);
    }
  }

  async function toggleLesson(enrollmentId, lessonId) {
    try {
      const updated = await apiRequest(`/enrollments/${enrollmentId}/lesson`, {
        method: 'PATCH',
        body: JSON.stringify({ lessonId })
      });
      setEnrollments(prev =>
        prev.map(item =>
          item._id === enrollmentId ? { ...item, completedLessons: updated.completedLessons } : item
        )
      );
      if (activeEnrollment?._id === enrollmentId) {
        setActiveEnrollment(prev => ({ ...prev, completedLessons: updated.completedLessons }));
      }
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCreateCourse(e) {
    e.preventDefault();
    try {
      await apiRequest('/courses', {
        method: 'POST',
        body: JSON.stringify({
          title: newCourse.title,
          description: newCourse.description,
          category: newCourse.category,
          price: Number(newCourse.price),
          modules: [
            {
              title: newCourse.moduleTitle,
              lessons: [{ title: newCourse.lessonTitle, videoUrl: newCourse.videoUrl }]
            }
          ]
        })
      });
      alert('Course added');
      setNewCourse({ ...newCourse, title: '', description: '' });
      loadCourses();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDeleteCourse(id) {
    try {
      await apiRequest(`/courses/${id}`, { method: 'DELETE' });
      loadCourses();
    } catch (err) {
      alert(err.message);
    }
  }

  function calcProgress(enrollment) {
    const total = enrollment.course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
    if (!total) return 0;
    return Math.round((enrollment.completedLessons.length / total) * 100);
  }

  const baseCourses = courses.length > 0 ? courses : DEMO_COURSES;
  const visibleCourses = baseCourses.filter(course => {
    const matchesSearch = course.title.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === 'All' || course.category === category;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="page">
      <header className="topbar">
        <div className="wrap nav-row">
          <div className="brand" onClick={() => setTab('courses')}>
            <span className="brand-mark">CH</span>
            <span className="brand-name">CourseHub</span>
          </div>
          <nav className="nav-links">
            <button className={tab === 'courses' ? 'active' : ''} onClick={() => setTab('courses')}>
              Courses
            </button>
            {user && (
              <button className={tab === 'my-learning' ? 'active' : ''} onClick={() => setTab('my-learning')}>
                My Learning
              </button>
            )}
            {user?.role === 'admin' && (
              <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
                Admin
              </button>
            )}
            {user ? (
              <button onClick={logout} className="btn-outline">Logout ({user.name})</button>
            ) : (
              <button onClick={() => setTab('auth')} className="btn-primary">Sign In</button>
            )}
          </nav>
        </div>
      </header>

      {tab === 'courses' && (
        <section className="hero">
          <div className="wrap hero-grid">
            <div>
              <span className="hero-badge">Enterprise Learning Platform</span>
              <h2>Build job-ready skills with structured, practical courses.</h2>
              <p className="hero-sub">
                Designed for professionals and teams looking for clear curricula, progress tracking, and hands-on modules without clutter.
              </p>
              <div className="hero-actions">
                <a href="#catalog" className="btn-primary">Browse Catalog</a>
                {!user && (
                  <button className="btn-ghost" onClick={() => setTab('auth')}>
                    Create Free Account
                  </button>
                )}
              </div>
            </div>

            <div className="hero-stats">
              <div className="stat-box">
                <strong>{baseCourses.length}+</strong>
                <span>Curated Tracks</span>
              </div>
              <div className="stat-box">
                <strong>100%</strong>
                <span>Self-Paced Modules</span>
              </div>
              <div className="stat-box">
                <strong>Live %</strong>
                <span>Progress Tracking</span>
              </div>
              <div className="stat-box">
                <strong>Secure</strong>
                <span>JWT &amp; Razorpay</span>
              </div>
            </div>
          </div>
        </section>
      )}

      <main className="wrap content" id="catalog">
        {tab === 'auth' && (
          <div className="auth-wrap">
            <form className="panel" onSubmit={handleAuth}>
              <h2>{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
              <p className="panel-sub">
                {authMode === 'login'
                  ? 'Sign in to access your enrolled courses and progress.'
                  : 'Get started with CourseHub in less than a minute.'}
              </p>
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="Full name"
                  required
                  value={authForm.name}
                  onChange={e => setAuthForm({ ...authForm, name: e.target.value })}
                />
              )}
              <input
                type="email"
                placeholder="Work or personal email"
                required
                value={authForm.email}
                onChange={e => setAuthForm({ ...authForm, email: e.target.value })}
              />
              <input
                type="password"
                placeholder="Password"
                required
                value={authForm.password}
                onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
              />
              <button type="submit" className="btn-primary full">
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
              <p className="switch-text">
                {authMode === 'login' ? "Don't have an account? " : 'Already registered? '}
                <span onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>
                  {authMode === 'login' ? 'Register here' : 'Sign in'}
                </span>
              </p>
            </form>
          </div>
        )}

        {tab === 'courses' && (
          <section>
            <div className="section-head">
              <div>
                <h2>Available Courses</h2>
                <p className="section-sub">
                  {courses.length === 0
                    ? 'Showing preview catalog — add courses via Admin panel to display live database items.'
                    : 'Explore our live catalog and enroll directly.'}
                </p>
              </div>
              <input
                className="search-box"
                type="text"
                placeholder="Search courses..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-row">
              {CATEGORIES.map(item => (
                <button
                  key={item}
                  className={category === item ? 'pill active' : 'pill'}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="course-grid">
              {visibleCourses.map(course => (
                <article key={course._id} className="course-card">
                  <div className="card-top">
                    <span className="tag">{course.category}</span>
                    {course.level && <span className="meta">{course.level}</span>}
                  </div>
                  <h3>{course.title}</h3>
                  <p>{course.description}</p>
                  {course.duration && <div className="duration">{course.duration} · Self-paced</div>}
                  <div className="card-foot">
                    <strong className="price">₹{course.price}</strong>
                    <button onClick={() => handleEnroll(course)} className="btn-primary">
                      Enroll Now
                    </button>
                  </div>
                </article>
              ))}
              {visibleCourses.length === 0 && (
                <div className="empty-state">
                  <p>No courses match your current search or filter.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'my-learning' && (
          <section>
            <h2 className="page-title">My Learning</h2>
            {!activeEnrollment ? (
              <div className="course-grid">
                {enrollments.map(item => (
                  <article key={item._id} className="course-card">
                    <h3>{item.course.title}</h3>
                    <p>Progress: {calcProgress(item)}%</p>
                    <div className="progress-bar">
                      <div style={{ width: `${calcProgress(item)}%` }} />
                    </div>
                    <button onClick={() => setActiveEnrollment(item)} className="btn-primary">
                      Open Course
                    </button>
                  </article>
                ))}
                {enrollments.length === 0 && (
                  <div className="empty-state">
                    <p>You have not enrolled in any course yet.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="panel wide">
                <button className="btn-outline back-btn" onClick={() => setActiveEnrollment(null)}>
                  ← Back to My Learning
                </button>
                <h3 style={{ marginTop: 14 }}>{activeEnrollment.course.title}</h3>
                <p>Overall progress: {calcProgress(activeEnrollment)}%</p>

                {activeEnrollment.course.modules.map(mod => (
                  <div key={mod._id} className="module-box">
                    <h4>{mod.title}</h4>
                    {mod.lessons.map(lesson => {
                      const done = activeEnrollment.completedLessons.includes(lesson._id);
                      return (
                        <div key={lesson._id} className="lesson-item">
                          <label>
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => toggleLesson(activeEnrollment._id, lesson._id)}
                            />
                            <span className={done ? 'done' : ''}>{lesson.title}</span>
                          </label>
                          <iframe
                            src={lesson.videoUrl}
                            title={lesson.title}
                            className="video-frame"
                            allowFullScreen
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'admin' && user?.role === 'admin' && (
          <section className="admin-layout">
            <form className="panel wide" onSubmit={handleCreateCourse}>
              <h2>Add New Course</h2>
              <input
                placeholder="Course title"
                required
                value={newCourse.title}
                onChange={e => setNewCourse({ ...newCourse, title: e.target.value })}
              />
              <textarea
                placeholder="Short description"
                rows={3}
                required
                value={newCourse.description}
                onChange={e => setNewCourse({ ...newCourse, description: e.target.value })}
              />
              <input
                type="number"
                placeholder="Price (INR)"
                required
                value={newCourse.price}
                onChange={e => setNewCourse({ ...newCourse, price: e.target.value })}
              />
              <input
                placeholder="Module title"
                value={newCourse.moduleTitle}
                onChange={e => setNewCourse({ ...newCourse, moduleTitle: e.target.value })}
              />
              <input
                placeholder="Lesson title"
                value={newCourse.lessonTitle}
                onChange={e => setNewCourse({ ...newCourse, lessonTitle: e.target.value })}
              />
              <input
                placeholder="Embed Video URL"
                value={newCourse.videoUrl}
                onChange={e => setNewCourse({ ...newCourse, videoUrl: e.target.value })}
              />
              <button type="submit" className="btn-primary">Create Course</button>
            </form>

            <div className="panel wide">
              <h2>Manage Courses</h2>
              {courses.map(c => (
                <div key={c._id} className="admin-row">
                  <span>{c.title} (₹{c.price})</span>
                  <button onClick={() => handleDeleteCourse(c._id)} className="delete-btn">
                    Delete
                  </button>
                </div>
              ))}
              {courses.length === 0 && <p className="panel-sub">No live courses in database yet.</p>}
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="wrap footer-row">
          <div>
            <strong>CourseHub</strong>
            <p>Professional learning management platform.</p>
          </div>
          <span className="footer-copy">© 2027 CourseHub. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}